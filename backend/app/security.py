"""Codes and tokens: cryptographically secure generation, keyed hashing, constant-time comparison."""

import hashlib
import hmac
import secrets

from .config import get_settings


def generate_otp() -> str:
    """Six random digits from the OS CSPRNG."""
    return f"{secrets.randbelow(1_000_000):06d}"


def _hmac(purpose: str, value: str) -> str:
    key = get_settings().wp_secret_key.encode()
    return hmac.new(key, f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()


def hash_otp(email: str, code: str) -> str:
    # Keyed (HMAC) so a leaked table cannot be brute-forced offline over the 10^6 possible codes.
    return _hmac("otp", f"{email}:{code}")


def otp_matches(email: str, code: str, stored_hash: str) -> bool:
    return hmac.compare_digest(hash_otp(email, code), stored_hash)


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    return _hmac("session", token)
