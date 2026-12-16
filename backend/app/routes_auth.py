"""Email + one-time-code sign-in.

POST /auth/otp/request  { email }        → 200 { resend_in_sec, expires_in_sec } once the email provider accepted it
POST /auth/otp/verify   { email, code }  → 200 { email } and an httpOnly session cookie
GET  /auth/me                            → 200 { email } for a valid session, else 401
POST /auth/logout                        → 204, session revoked and cookie cleared

Codes are never returned by the API and never logged. With WP_AUTH_PROVIDER=supabase, Supabase
generates, emails and checks the code; the limits, sessions and responses here stay the same.
"""

import ipaddress
import math
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .db import get_db
from .mailer import EmailSendError, Mailer, get_mailer
from .models import AuthSession, OtpCode, User, aware, utcnow
from .security import generate_otp, hash_otp, hash_session_token, new_session_token, otp_matches
from .supabase_otp import ProviderRateLimited, ProviderRejectedEmail, ProviderUnavailable, SupabaseOtp, get_supabase_otp

router = APIRouter(prefix="/auth", tags=["auth"])

DB = Annotated[Session, Depends(get_db)]
Cfg = Annotated[Settings, Depends(get_settings)]
Supabase = Annotated[SupabaseOtp | None, Depends(get_supabase_otp)]

SEND_FAILED = "We couldn't send the verification email right now. Please try again."


class RequestCodeIn(BaseModel):
    email: EmailStr


class VerifyCodeIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


def _normalise(email: str) -> str:
    return email.strip().lower()


def _client_ip(request: Request, settings: Settings) -> str:
    if settings.wp_client_ip_header:
        value = request.headers.get(settings.wp_client_ip_header)
        if value:
            return value.strip()[:64]
    return (request.client.host if request.client else "unknown")[:64]


def _is_local(ip: str) -> bool:
    """The Next.js server on this machine: every visitor shares its address, so it is not a network."""
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def _too_many(detail: str, retry_after: int | None = None) -> HTTPException:
    headers = {"Retry-After": str(retry_after)} if retry_after else None
    return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail=detail, headers=headers)


@router.post("/otp/request")
def request_code(body: RequestCodeIn, request: Request, db: DB, settings: Cfg, mailer: Annotated[Mailer, Depends(get_mailer)], supabase: Supabase):
    email = _normalise(body.email)
    now = utcnow()
    hour_ago = now - timedelta(hours=1)
    ip = _client_ip(request, settings)

    # Resend cooldown: counted from the last code that was actually emailed.
    last_sent = db.scalar(
        select(func.max(OtpCode.sent_at)).where(OtpCode.email == email, OtpCode.sent_at.is_not(None))
    )
    last_sent = aware(last_sent)
    if last_sent is not None:
        wait = settings.resend_cooldown_seconds - (now - last_sent).total_seconds()
        if wait > 0:
            secs = math.ceil(wait)
            raise _too_many(f"Please wait {secs}s before requesting a new code.", secs)

    # Limits count only codes that were actually emailed: a failed send must not lock anyone out.
    sent = OtpCode.sent_at.is_not(None)
    per_email = db.scalar(select(func.count()).where(OtpCode.email == email, sent, OtpCode.created_at >= hour_ago)) or 0
    if per_email >= settings.max_codes_per_email_per_hour:
        raise _too_many("Too many codes requested for this email. Please try again in an hour.", 3600)
    if not _is_local(ip):
        per_ip = db.scalar(select(func.count()).where(OtpCode.request_ip == ip, sent, OtpCode.created_at >= hour_ago)) or 0
        if per_ip >= settings.max_codes_per_ip_per_hour:
            raise _too_many("Too many code requests from this network. Please try again later.", 3600)
    today = db.scalar(select(func.count()).where(sent, OtpCode.created_at >= now - timedelta(days=1))) or 0
    if today >= settings.max_codes_per_day_total:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Sign-in codes are temporarily unavailable. Please try again later.",
        )

    # A new code replaces every earlier one.
    db.execute(
        update(OtpCode)
        .where(OtpCode.email == email, OtpCode.consumed_at.is_(None), OtpCode.invalidated_at.is_(None))
        .values(invalidated_at=now)
    )
    # With Supabase this local code is never sent: the row only records the request for the limits.
    code = generate_otp()
    row = OtpCode(
        email=email,
        code_hash=hash_otp(email, code),
        created_at=now,
        expires_at=now + timedelta(seconds=settings.otp_ttl_seconds),
        request_ip=ip,
    )
    db.add(row)
    db.commit()

    def give_up(error: HTTPException) -> HTTPException:
        row.invalidated_at = utcnow()
        db.commit()
        return error

    if supabase is not None:
        try:
            supabase.send(email)
        except ProviderRateLimited:
            raise give_up(_too_many("Please wait a minute before requesting a new code.", 60)) from None
        except ProviderRejectedEmail:
            raise give_up(HTTPException(status.HTTP_400_BAD_REQUEST, detail="Please enter a valid email address.")) from None
        except ProviderUnavailable:
            raise give_up(HTTPException(status.HTTP_502_BAD_GATEWAY, detail=SEND_FAILED)) from None
    else:
        try:
            mailer.send_otp(email, code)
        except EmailSendError:
            raise give_up(HTTPException(status.HTTP_502_BAD_GATEWAY, detail=SEND_FAILED)) from None

    row.sent_at = utcnow()
    db.commit()
    return {"resend_in_sec": settings.resend_cooldown_seconds, "expires_in_sec": settings.otp_ttl_seconds}


@router.post("/otp/verify")
def verify_code(body: VerifyCodeIn, request: Request, response: Response, db: DB, settings: Cfg, supabase: Supabase):
    email = _normalise(body.email)
    now = utcnow()
    hour_ago = now - timedelta(hours=1)

    # Brute-force guard across codes: wrong attempts for this email in the last hour.
    failed = db.scalar(
        select(func.coalesce(func.sum(OtpCode.attempts), 0)).where(OtpCode.email == email, OtpCode.created_at >= hour_ago)
    ) or 0
    if failed >= settings.max_failed_attempts_per_email_per_hour:
        raise _too_many("Too many incorrect attempts. Please try again in an hour.", 3600)

    row = db.scalars(
        select(OtpCode)
        .where(OtpCode.email == email, OtpCode.sent_at.is_not(None))
        .order_by(OtpCode.created_at.desc(), OtpCode.id.desc())
        .limit(1)
        .with_for_update()
    ).first()

    if row is None or row.consumed_at is not None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="No active code for this email. Please request a new code.")
    if row.invalidated_at is not None:
        if row.attempts >= settings.max_attempts_per_code:
            raise _too_many("Too many incorrect attempts. Please request a new code.")
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="This code is no longer valid. Please request a new code.")
    if aware(row.expires_at) <= now:  # type: ignore[operator]
        row.invalidated_at = now
        db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="This code has expired. Please request a new code.")

    if supabase is not None:
        try:
            correct = supabase.verify(email, body.code)
        except ProviderUnavailable:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="We couldn't check the code right now. Please try again.") from None
    else:
        correct = otp_matches(email, body.code, row.code_hash)
    if not correct:
        row.attempts += 1
        left = settings.max_attempts_per_code - row.attempts
        if left <= 0:
            row.invalidated_at = now
            db.commit()
            raise _too_many("Too many incorrect attempts. Please request a new code.")
        db.commit()
        noun = "attempt" if left == 1 else "attempts"
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"That code is not correct. {left} {noun} left.")

    # Correct: consume it (single use), then sign the user in.
    row.consumed_at = now
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, created_at=now)
        db.add(user)
        db.flush()
    user.last_login_at = now

    token = new_session_token()
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            created_at=now,
            expires_at=now + timedelta(days=settings.session_days),
            user_agent=(request.headers.get("user-agent") or "")[:255] or None,
        )
    )
    db.commit()

    response.set_cookie(
        settings.session_cookie_name,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.wp_cookie_secure,
        samesite="lax",
        path="/",
    )
    return {"email": email}


def _active_session(db: Session, token: str | None) -> tuple[AuthSession, User] | None:
    if not token:
        return None
    found = db.execute(
        select(AuthSession, User)
        .join(User, User.id == AuthSession.user_id)
        .where(AuthSession.token_hash == hash_session_token(token), AuthSession.revoked_at.is_(None))
    ).first()
    if found is None:
        return None
    sess, user = found
    if aware(sess.expires_at) <= utcnow():  # type: ignore[operator]
        return None
    return sess, user


@router.get("/me")
def me(db: DB, settings: Cfg, wp_session: Annotated[str | None, Cookie()] = None):
    found = _active_session(db, wp_session)
    if found is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not signed in.")
    return {"email": found[1].email}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response, db: DB, settings: Cfg, wp_session: Annotated[str | None, Cookie()] = None):
    found = _active_session(db, wp_session)
    if found is not None:
        found[0].revoked_at = utcnow()
        db.commit()
    response.delete_cookie(settings.session_cookie_name, path="/", httponly=True, secure=settings.wp_cookie_secure, samesite="lax")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
