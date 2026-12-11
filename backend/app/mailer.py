"""Sending the verification email. Codes are never logged."""

import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol

import httpx

from . import email_template
from .config import Settings, get_settings

log = logging.getLogger("worldpulse.mail")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"


class EmailSendError(Exception):
    """The provider did not accept the message."""


class Mailer(Protocol):
    def send_otp(self, to: str, code: str) -> None: ...


class BrevoMailer:
    def __init__(self, api_key: str, sender_email: str, sender_name: str) -> None:
        self._key = api_key
        self._sender = {"email": sender_email, "name": sender_name}

    def send_otp(self, to: str, code: str) -> None:
        payload = {
            "sender": self._sender,
            "to": [{"email": to}],
            "subject": email_template.SUBJECT,
            "htmlContent": email_template.html_body(code),
            "textContent": email_template.text_body(code),
            "tags": ["otp"],
        }
        try:
            res = httpx.post(
                BREVO_URL,
                json=payload,
                headers={"api-key": self._key, "accept": "application/json"},
                timeout=10.0,
            )
        except httpx.HTTPError as exc:
            log.warning("Email provider unreachable: %s", type(exc).__name__)
            raise EmailSendError("provider unreachable") from exc
        if res.status_code >= 300:
            # Log the provider's status/code only (no recipient body, no code).
            reason = ""
            try:
                reason = str(res.json().get("code", ""))
            except ValueError:
                pass
            log.warning("Email provider rejected the message: HTTP %s %s", res.status_code, reason)
            raise EmailSendError(f"provider returned {res.status_code}")


class OutboxMailer:
    """Development/test only: writes the email to a folder instead of sending it."""

    def __init__(self, folder: str) -> None:
        self._dir = Path(folder)

    def send_otp(self, to: str, code: str) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f")
        (self._dir / f"{stamp}.json").write_text(
            json.dumps({"to": to, "subject": email_template.SUBJECT, "text": email_template.text_body(code)}),
            encoding="utf-8",
        )


class UnconfiguredMailer:
    def send_otp(self, to: str, code: str) -> None:
        log.error("Email delivery is not configured (set BREVO_API_KEY and BREVO_SENDER_EMAIL)")
        raise EmailSendError("not configured")


def build_mailer(settings: Settings) -> Mailer:
    if settings.wp_dev_outbox_dir and settings.wp_env != "production":
        return OutboxMailer(settings.wp_dev_outbox_dir)
    if settings.brevo_api_key and settings.brevo_sender_email:
        return BrevoMailer(settings.brevo_api_key, settings.brevo_sender_email, settings.brevo_sender_name)
    return UnconfiguredMailer()


def get_mailer() -> Mailer:
    return build_mailer(get_settings())
