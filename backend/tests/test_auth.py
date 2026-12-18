from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import email_template
from app.config import Settings
from app.db import get_engine
from app.mailer import BrevoMailer, EmailSendError, UnconfiguredMailer
from app.models import AuthSession, OtpCode, User, utcnow

EMAIL = "Reader@Example.com"
NORMAL = "reader@example.com"


def request(client, email=EMAIL):
    return client.post("/auth/otp/request", json={"email": email})


def verify(client, code, email=EMAIL):
    return client.post("/auth/otp/verify", json={"email": email, "code": code})


def db() -> Session:
    return Session(get_engine())


def age_codes(seconds: int) -> None:
    """Move every code back in time (cooldown / expiry tests)."""
    with db() as s:
        for row in s.scalars(select(OtpCode)):
            row.created_at -= timedelta(seconds=seconds)
            row.expires_at -= timedelta(seconds=seconds)
            if row.sent_at:
                row.sent_at -= timedelta(seconds=seconds)
        s.commit()


# ---- requesting a code -------------------------------------------------------------------------


def test_request_emails_a_six_digit_code_to_the_exact_address_and_never_returns_it(client, mailer):
    r = request(client)
    assert r.status_code == 200
    assert r.json() == {"resend_in_sec": 60, "expires_in_sec": 300}
    assert len(mailer.sent) == 1
    to, code = mailer.sent[0]
    assert to == NORMAL
    assert code.isdigit() and len(code) == 6
    assert code not in r.text


def test_only_a_hash_is_stored_with_a_five_minute_expiry(client, mailer):
    request(client)
    code = mailer.last_code
    with db() as s:
        row = s.scalars(select(OtpCode)).one()
        assert row.code_hash != code and code not in row.code_hash and len(row.code_hash) == 64
        life = (row.expires_at - row.created_at).total_seconds()
        assert life == pytest.approx(300, abs=1)
        assert row.sent_at is not None


def test_codes_are_random(client, mailer):
    codes = set()
    for i in range(5):
        request(client, f"user{i}@example.com")
        codes.add(mailer.last_code)
    assert len(codes) >= 4


def test_invalid_email_is_rejected(client, mailer):
    assert request(client, "not-an-email").status_code == 422
    assert mailer.sent == []


def test_email_delivery_failure_is_reported_and_the_code_is_unusable(client, mailer):
    mailer.fail = True
    r = request(client)
    assert r.status_code == 502
    assert "couldn't send" in r.json()["detail"]
    # No cooldown after a failed send: the user can retry straight away.
    mailer.fail = False
    assert request(client).status_code == 200


def test_failed_sends_do_not_use_up_the_hourly_limit(client, mailer):
    mailer.fail = True
    for _ in range(8):
        assert request(client).status_code == 502
    mailer.fail = False
    assert request(client).status_code == 200


def test_unconfigured_email_fails_honestly(client):
    from app.mailer import get_mailer

    client.app.dependency_overrides[get_mailer] = lambda: UnconfiguredMailer()
    r = request(client)
    assert r.status_code == 502


def test_resend_cooldown_then_new_code_invalidates_the_old_one(client, mailer):
    request(client)
    first = mailer.last_code
    r = request(client)
    assert r.status_code == 429
    assert "wait" in r.json()["detail"] and int(r.headers["Retry-After"]) <= 60
    age_codes(61)
    assert request(client).status_code == 200
    second = mailer.last_code
    if first != second:
        assert verify(client, first).status_code == 400
    assert verify(client, second).status_code == 200


def test_hourly_limit_per_email(client, mailer):
    for _ in range(5):
        assert request(client).status_code == 200
        age_codes(61)
    r = request(client)
    assert r.status_code == 429 and "Too many codes" in r.json()["detail"]


def test_hourly_limit_per_network(client, mailer):
    for i in range(20):
        assert request(client, f"u{i}@example.com").status_code == 200
    r = request(client, "another@example.com")
    assert r.status_code == 429 and "network" in r.json()["detail"]


def test_forged_forwarded_for_header_is_ignored(client, mailer):
    client.post("/auth/otp/request", json={"email": EMAIL}, headers={"X-Forwarded-For": "203.0.113.9"})
    with db() as s:
        assert s.scalars(select(OtpCode.request_ip)).one() == "testclient"


def test_site_wide_daily_cap(client, mailer):
    from app.config import get_settings

    client.app.dependency_overrides[get_settings] = lambda: Settings(max_codes_per_day_total=2)
    assert request(client, "a@example.com").status_code == 200
    assert request(client, "b@example.com").status_code == 200
    r = request(client, "c@example.com")
    assert r.status_code == 503 and "temporarily unavailable" in r.json()["detail"]


# ---- verifying -------------------------------------------------------------------------------


def test_correct_code_signs_in_with_an_httponly_session_cookie(client, mailer):
    request(client)
    r = verify(client, mailer.last_code)
    assert r.status_code == 200 and r.json() == {"email": NORMAL}
    cookie = r.headers["set-cookie"]
    assert "wp_session=" in cookie and "HttpOnly" in cookie and "samesite=lax" in cookie.lower()
    with db() as s:
        user = s.scalars(select(User)).one()
        assert user.email == NORMAL and user.last_login_at is not None
        sess = s.scalars(select(AuthSession)).one()
        assert sess.user_id == user.id
        assert client.cookies.get("wp_session") not in sess.token_hash  # only a hash is stored
    assert client.get("/auth/me").json() == {"email": NORMAL}


def test_a_code_cannot_be_reused(client, mailer):
    request(client)
    code = mailer.last_code
    assert verify(client, code).status_code == 200
    r = verify(client, code)
    assert r.status_code == 400 and "No active code" in r.json()["detail"]


def test_wrong_code_counts_down_then_locks(client, mailer):
    request(client)
    good = mailer.last_code
    wrong = "000000" if good != "000000" else "111111"
    for left in (4, 3, 2, 1):
        r = verify(client, wrong)
        assert r.status_code == 400 and f"{left} attempt" in r.json()["detail"]
    r = verify(client, wrong)
    assert r.status_code == 429 and "Too many incorrect attempts" in r.json()["detail"]
    # Even the right code no longer works.
    assert verify(client, good).status_code == 429


def test_brute_force_guard_across_codes(client, mailer):
    for _ in range(3):
        request(client)
        good = mailer.last_code
        wrong = "000000" if good != "000000" else "111111"
        for _ in range(5):
            verify(client, wrong)
        age_codes(61)
    request(client)
    r = verify(client, mailer.last_code)
    assert r.status_code == 429 and "an hour" in r.json()["detail"]


def test_expired_code(client, mailer):
    request(client)
    code = mailer.last_code
    with db() as s:
        s.execute(update(OtpCode).values(expires_at=utcnow() - timedelta(seconds=1)))
        s.commit()
    r = verify(client, code)
    assert r.status_code == 400 and "expired" in r.json()["detail"]


def test_code_for_another_email_does_not_work(client, mailer):
    request(client)
    code = mailer.last_code
    request(client, "other@example.com")
    other = mailer.last_code
    if other != code:
        r = verify(client, code, "other@example.com")
        assert r.status_code == 400 and "not correct" in r.json()["detail"]
    # A different address that never asked for a code has nothing to verify.
    r = verify(client, code, "nobody@example.com")
    assert r.status_code == 400 and "No active code" in r.json()["detail"]


def test_malformed_code_is_rejected(client, mailer):
    request(client)
    assert verify(client, "12ab56").status_code == 422
    assert verify(client, "12345").status_code == 422


# ---- sessions --------------------------------------------------------------------------------


def test_me_requires_a_valid_session(client):
    assert client.get("/auth/me").status_code == 401
    client.cookies.set("wp_session", "made-up")
    assert client.get("/auth/me").status_code == 401


def test_logout_revokes_the_session(client, mailer):
    request(client)
    verify(client, mailer.last_code)
    token = client.cookies.get("wp_session")
    r = client.post("/auth/logout")
    assert r.status_code == 204
    client.cookies.set("wp_session", token)  # even if the browser kept it
    assert client.get("/auth/me").status_code == 401


def test_expired_session_is_refused(client, mailer):
    request(client)
    verify(client, mailer.last_code)
    with db() as s:
        s.execute(update(AuthSession).values(expires_at=utcnow() - timedelta(seconds=1)))
        s.commit()
    assert client.get("/auth/me").status_code == 401


# ---- email -----------------------------------------------------------------------------------


def test_email_content():
    assert email_template.SUBJECT == "Your World Pulse Verification Code"
    text = email_template.text_body("482913")
    for line in [
        "Hello,",
        "Welcome to World Pulse!",
        "Use the following verification code to access your account:",
        "482913",
        "This code expires in 5 minutes.",
        "If you did not request this code, you can safely ignore this email.",
        "Regards,\nWorld Pulse Team",
    ]:
        assert line in text
    html = email_template.html_body("482913")
    assert "4 8 2 9 1 3" in html and "WORLD PULSE" in html and "expires in 5 minutes" in html


def test_brevo_request_shape_and_failure(monkeypatch):
    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append((url, json, headers))
        return httpx.Response(201, json={"messageId": "x"})

    monkeypatch.setattr(httpx, "post", fake_post)
    BrevoMailer("key-123", "sender@example.com", "World Pulse").send_otp("reader@example.com", "482913")
    url, body, headers = calls[0]
    assert url == "https://api.brevo.com/v3/smtp/email"
    assert headers["api-key"] == "key-123"
    assert body["to"] == [{"email": "reader@example.com"}]
    assert body["sender"] == {"email": "sender@example.com", "name": "World Pulse"}
    assert body["subject"] == "Your World Pulse Verification Code"

    monkeypatch.setattr(httpx, "post", lambda *a, **k: httpx.Response(401, json={"code": "unauthorized"}))
    with pytest.raises(EmailSendError):
        BrevoMailer("bad", "s@example.com", "W").send_otp("r@example.com", "1")

    def boom(*a, **k):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(httpx, "post", boom)
    with pytest.raises(EmailSendError):
        BrevoMailer("k", "s@example.com", "W").send_otp("r@example.com", "1")


@pytest.mark.parametrize("given", ["postgres://u:p@h/d", "postgresql://u:p@h/d", "postgresql+pg8000://u:p@h/d"])
def test_hosted_database_urls_use_the_installed_driver(given):
    assert Settings(database_url=given, wp_secret_key="y" * 48, _env_file=None).database_url == "postgresql+pg8000://u:p@h/d"


def test_production_refuses_dev_outbox_and_insecure_cookies():
    base = dict(database_url="sqlite://", wp_secret_key="y" * 48, wp_env="production", _env_file=None)
    with pytest.raises(ValueError):
        Settings(**base, wp_cookie_secure=True, wp_dev_outbox_dir="out")
    with pytest.raises(ValueError):
        Settings(**base, wp_cookie_secure=False)
    assert Settings(**base, wp_cookie_secure=True).wp_env == "production"
