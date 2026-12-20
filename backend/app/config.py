"""Settings, read from environment variables (and backend/.env in development)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parent.parent
LOCAL_HOSTS = {"", "localhost", "127.0.0.1", "::1"}


class Settings(BaseSettings):
    # hide_input_in_errors: a settings mistake must not print passwords or keys into the logs.
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True)

    wp_env: Literal["development", "test", "production"] = "development"
    database_url: str
    # Key for HMAC hashing of one-time codes and session tokens. Never sent anywhere.
    wp_secret_key: str = Field(min_length=32)

    # The certificate authority that signs the database server's certificate: the PEM text itself, or
    # the path of a .crt file. When set, the server must prove it is the host in DATABASE_URL
    # (the same as sslmode=verify-full). Public, not a secret; for Supabase it is prod-ca-2021.crt.
    wp_db_ca_cert: str = ""

    # The API runs as short-lived copies that start on demand (Vercel sets VERCEL=1 itself). Then
    # starting up never touches the database: run `python -m app.setup_db` once per release instead.
    wp_serverless: bool = Field(default=False, validation_alias=AliasChoices("WP_SERVERLESS", "VERCEL"))

    wp_frontend_origin: str = "http://localhost:3000"
    wp_cookie_secure: bool = False
    # Header that carries the real client address, set by a proxy you control in deployment
    # (e.g. "x-real-ip"). Empty = use the connecting address. Never X-Forwarded-For from browsers:
    # the Next.js /api rewrite passes that header through unchanged, so it can be forged.
    wp_client_ip_header: str = ""

    # Transactional email (Brevo). Keys live only here, on the server.
    brevo_api_key: str = ""
    brevo_sender_email: str = ""
    brevo_sender_name: str = "World Pulse"
    # Development/test only: write emails to this folder instead of sending them. Refused in production.
    wp_dev_outbox_dir: str = ""

    # Who sends and checks sign-in codes: "local" (this API + Brevo/outbox above) or "supabase"
    # (Supabase Auth emails the code through the SMTP set in its dashboard and checks it).
    wp_auth_provider: Literal["local", "supabase"] = "local"
    # Supabase project URL and publishable key (public values; no secret key is needed).
    supabase_url: str = ""
    supabase_publishable_key: str = ""

    # One-time code policy.
    otp_ttl_seconds: int = 300
    resend_cooldown_seconds: int = 60
    max_codes_per_email_per_hour: int = 5
    max_codes_per_ip_per_hour: int = 20
    # Site-wide cap; stays under Brevo's free 300 emails/day so the quota is never exhausted.
    max_codes_per_day_total: int = 280
    max_attempts_per_code: int = 5
    max_failed_attempts_per_email_per_hour: int = 15

    # News. Automation (n8n) submits articles to /ingest with this bearer token; empty = ingestion off.
    wp_ingest_token: str = ""
    # The n8n workflow that looks for missing older news is connected. While false, a search that
    # finds nothing says so and no request is stored.
    wp_discovery_enabled: bool = False
    # Load the curated historical stories (demonstration data) during setup (see setup_db.py).
    wp_seed_curated: bool = True

    session_days: int = 7
    session_cookie_name: str = "wp_session"

    @field_validator("database_url")
    @classmethod
    def _use_pg8000(cls, url: str) -> str:
        """Hosts such as Render give postgres:// or postgresql:// URLs; this app's driver is pg8000."""
        for scheme in ("postgres://", "postgresql://"):
            if url.startswith(scheme):
                return "postgresql+pg8000://" + url[len(scheme):]
        return url

    @model_validator(mode="after")
    def _production_rules(self) -> "Settings":
        if self.wp_auth_provider == "supabase":
            if not self.supabase_url.startswith("https://") or not self.supabase_publishable_key:
                raise ValueError("WP_AUTH_PROVIDER=supabase needs SUPABASE_URL (https) and SUPABASE_PUBLISHABLE_KEY")
        host = (make_url(self.database_url).host or "").lower().rstrip(".")
        must_verify = host not in LOCAL_HOSTS and (self.wp_serverless or host.endswith((".supabase.com", ".supabase.co")))
        if must_verify and not self.wp_db_ca_cert.strip():
            raise ValueError("WP_DB_CA_CERT is required: the hosted database's identity could not be checked without it")
        if self.wp_env == "production":
            if self.wp_dev_outbox_dir:
                raise ValueError("WP_DEV_OUTBOX_DIR must not be set in production")
            if not self.wp_cookie_secure:
                raise ValueError("WP_COOKIE_SECURE must be true in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
