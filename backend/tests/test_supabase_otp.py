"""Sign-in with codes sent and checked by Supabase (WP_AUTH_PROVIDER=supabase), using a fake Supabase."""

import httpx
import pytest

from app.config import Settings
from app.supabase_otp import (
    ProviderRateLimited,
    ProviderRejectedEmail,
    ProviderUnavailable,
    SupabaseOtp,
    build_supabase_otp,
    get_supabase_otp,
)

EMAIL = "reader@example.com"
URL = "https://project.supabase.co"


class FakeSupabase:
    """Stands in for SupabaseOtp: records sends, accepts one code per email."""

    def __init__(self) -> None:
        self.sent: list[str] = []
        self.codes: dict[str, str] = {}
        self.send_error: Exception | None = None
        self.verify_error: Exception | None = None

    def send(self, email: str) -> None:
        if self.send_error:
            raise self.send_error
        self.sent.append(email)
        self.codes[email] = "246810"

    def verify(self, email: str, code: str) -> bool:
        if self.verify_error:
            raise self.verify_error
        return self.codes.get(email) == code


@pytest.fixture()
def supa(client, mailer):
    fake = FakeSupabase()
    client.app.dependency_overrides[get_supabase_otp] = lambda: fake
    return fake


def request(client, email=EMAIL):
    return client.post("/auth/otp/request", json={"email": email})


def verify(client, code, email=EMAIL):
    return client.post("/auth/otp/verify", json={"email": email, "code": code})


def test_supabase_sends_the_code_and_this_api_sends_nothing(client, mailer, supa):
    r = request(client, "  Reader@Example.com ")
    assert r.status_code == 200
    assert r.json() == {"resend_in_sec": 60, "expires_in_sec": 300}
    assert supa.sent == [EMAIL]
    assert mailer.sent == []


def test_a_code_supabase_accepts_signs_in_with_our_session(client, supa):
    request(client)
    r = verify(client, "246810")
    assert r.status_code == 200 and r.json() == {"email": EMAIL}
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.get("/auth/me").json() == {"email": EMAIL}


def test_a_wrong_code_counts_down_and_locks(client, supa):
    request(client)
    for left in (4, 3, 2, 1):
        r = verify(client, "000000")
        assert r.status_code == 400 and f"{left} attempt" in r.json()["detail"]
    assert verify(client, "000000").status_code == 429
    # Locked: even the right code no longer works for that request.
    assert verify(client, "246810").status_code == 429


def test_our_limits_still_apply_before_supabase_is_called(client, supa):
    request(client)
    r = request(client)
    assert r.status_code == 429 and "wait" in r.json()["detail"]
    assert supa.sent == [EMAIL]


def test_supabase_rate_limit_is_reported_and_does_not_count(client, supa):
    supa.send_error = ProviderRateLimited("over_email_send_rate_limit")
    r = request(client)
    assert r.status_code == 429 and "minute" in r.json()["detail"]
    supa.send_error = None
    assert request(client).status_code == 200  # the failed request didn't start a cooldown


def test_supabase_unreachable_or_invalid_email(client, supa):
    supa.send_error = ProviderUnavailable("down")
    r = request(client)
    assert r.status_code == 502 and "couldn't send" in r.json()["detail"]
    supa.send_error = ProviderRejectedEmail("email_address_invalid")
    assert request(client).status_code == 400
    assert verify(client, "246810").status_code == 400  # nothing was sent, so no code is active


def test_check_failure_does_not_use_an_attempt(client, supa):
    request(client)
    supa.verify_error = ProviderUnavailable("down")
    assert verify(client, "246810").status_code == 502
    supa.verify_error = None
    assert verify(client, "246810").status_code == 200


# --- The HTTP client itself, against a fake Supabase server -------------------------------


def _client(monkeypatch, handler):
    calls: list[tuple[str, dict, dict]] = []

    def fake_post(url, json=None, headers=None, timeout=None):
        calls.append((url, json or {}, headers or {}))
        return handler(url, json or {}, headers or {})

    monkeypatch.setattr(httpx, "post", fake_post)
    return SupabaseOtp(URL + "/", "sb_publishable_test"), calls


def test_send_request_shape(monkeypatch):
    otp, calls = _client(monkeypatch, lambda *a: httpx.Response(200, json={}))
    otp.send(EMAIL)
    url, body, headers = calls[0]
    assert url == f"{URL}/auth/v1/otp"
    assert body == {"email": EMAIL, "create_user": True}
    assert headers["apikey"] == "sb_publishable_test"
    assert "Authorization" not in headers


@pytest.mark.parametrize(
    ("status", "body", "error"),
    [
        (429, {"error_code": "over_email_send_rate_limit"}, ProviderRateLimited),
        (400, {"error_code": "email_address_invalid"}, ProviderRejectedEmail),
        (500, {"error_code": "unexpected_failure"}, ProviderUnavailable),
    ],
)
def test_send_errors(monkeypatch, status, body, error):
    otp, _ = _client(monkeypatch, lambda *a: httpx.Response(status, json=body))
    with pytest.raises(error):
        otp.send(EMAIL)


def test_send_unreachable(monkeypatch):
    def boom(*a, **k):
        raise httpx.ConnectError("no route")

    monkeypatch.setattr(httpx, "post", boom)
    with pytest.raises(ProviderUnavailable):
        SupabaseOtp(URL, "k").send(EMAIL)


def test_verify_accepts_then_ends_the_supabase_session(monkeypatch):
    def handler(url, body, headers):
        if url.endswith("/verify"):
            return httpx.Response(200, json={"access_token": "at", "user": {"email": "Reader@Example.com"}})
        return httpx.Response(204)

    otp, calls = _client(monkeypatch, handler)
    assert otp.verify(EMAIL, "123456") is True
    assert calls[0][1] == {"type": "email", "email": EMAIL, "token": "123456"}
    assert calls[1][0] == f"{URL}/auth/v1/logout?scope=local"
    assert calls[1][2]["Authorization"] == "Bearer at"


def test_verify_rejects_wrong_codes_and_other_addresses(monkeypatch):
    otp, _ = _client(monkeypatch, lambda *a: httpx.Response(403, json={"error_code": "otp_expired"}))
    assert otp.verify(EMAIL, "123456") is False
    otp, _ = _client(monkeypatch, lambda *a: httpx.Response(200, json={"access_token": "at", "user": {"email": "other@example.com"}}))
    assert otp.verify(EMAIL, "123456") is False
    otp, _ = _client(monkeypatch, lambda *a: httpx.Response(503))
    with pytest.raises(ProviderUnavailable):
        otp.verify(EMAIL, "123456")


def test_settings_choose_the_provider():
    base = {"database_url": "sqlite://", "wp_secret_key": "x" * 40}
    assert build_supabase_otp(Settings(**base, wp_auth_provider="local")) is None
    assert isinstance(
        build_supabase_otp(Settings(**base, wp_auth_provider="supabase", supabase_url=URL, supabase_publishable_key="k")), SupabaseOtp
    )
    with pytest.raises(ValueError):
        Settings(**base, wp_auth_provider="supabase", supabase_url="", supabase_publishable_key="")
