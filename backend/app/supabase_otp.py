"""Email one-time codes sent and checked by Supabase Auth.

With WP_AUTH_PROVIDER=supabase the code is generated, emailed (through the SMTP configured in the
Supabase dashboard) and verified by Supabase. This API still applies its own limits and issues its
own httpOnly session, so the sign-in pages, /dashboard and /me work unchanged. The Supabase session
returned by a successful check is not kept: it is signed out straight away.

Only the project URL and the publishable key are used (both are public values). Codes are never
logged or returned.
"""

import logging

import httpx

from .config import Settings, get_settings

log = logging.getLogger("worldpulse.supabase")


class ProviderUnavailable(Exception):
    """Supabase could not be reached or refused the request for a reason that isn't the user's."""


class ProviderRateLimited(Exception):
    """Supabase's own limit on emails was hit."""


class ProviderRejectedEmail(Exception):
    """Supabase considers the address invalid."""


def _error_code(res: httpx.Response) -> str:
    try:
        body = res.json()
    except ValueError:
        return ""
    return str(body.get("error_code") or body.get("code") or "")


class SupabaseOtp:
    def __init__(self, url: str, publishable_key: str, timeout: float = 10.0) -> None:
        self._base = url.rstrip("/") + "/auth/v1"
        self._headers = {"apikey": publishable_key, "Content-Type": "application/json"}
        self._timeout = timeout

    def _post(self, path: str, payload: dict | None, headers: dict | None = None) -> httpx.Response:
        try:
            return httpx.post(f"{self._base}{path}", json=payload, headers={**self._headers, **(headers or {})}, timeout=self._timeout)
        except httpx.HTTPError as exc:
            log.warning("Supabase unreachable: %s", type(exc).__name__)
            raise ProviderUnavailable("unreachable") from exc

    def send(self, email: str) -> None:
        """Ask Supabase to email a code. New addresses become Supabase users."""
        res = self._post("/otp", {"email": email, "create_user": True})
        if res.status_code < 300:
            return
        code = _error_code(res)
        log.warning("Supabase refused to send a code: HTTP %s %s", res.status_code, code)
        if res.status_code == 429 or "rate_limit" in code:
            raise ProviderRateLimited(code)
        if code in ("email_address_invalid", "validation_failed"):
            raise ProviderRejectedEmail(code)
        raise ProviderUnavailable(f"HTTP {res.status_code} {code}")

    def verify(self, email: str, code: str) -> bool:
        """True if Supabase accepts the code for this email; False if it is wrong or expired."""
        res = self._post("/verify", {"type": "email", "email": email, "token": code})
        if res.status_code in (400, 401, 403, 404, 422):
            return False
        if res.status_code >= 300:
            log.warning("Supabase could not check a code: HTTP %s %s", res.status_code, _error_code(res))
            raise ProviderUnavailable(f"HTTP {res.status_code}")
        try:
            body = res.json()
        except ValueError as exc:
            raise ProviderUnavailable("unreadable response") from exc
        confirmed = str((body.get("user") or {}).get("email") or "").strip().lower()
        if confirmed != email:
            log.warning("Supabase confirmed a different address than the one requested")
            return False
        token = body.get("access_token")
        if token:
            # This API keeps its own session; end the Supabase one so no refresh token stays live.
            try:
                self._post("/logout?scope=local", None, {"Authorization": f"Bearer {token}"})
            except ProviderUnavailable:
                pass
        return True


def get_supabase_otp() -> SupabaseOtp | None:
    return build_supabase_otp(get_settings())


def build_supabase_otp(settings: Settings) -> SupabaseOtp | None:
    if settings.wp_auth_provider != "supabase":
        return None
    return SupabaseOtp(settings.supabase_url, settings.supabase_publishable_key)
