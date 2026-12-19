"""Tests run against the separate world_pulse_test database; email goes to an in-memory recorder."""

import os
import re
from pathlib import Path

import pytest

# Point the app at the test database before it is imported.
_env = Path(__file__).resolve().parent.parent / ".env"
if "WP_TEST_DATABASE_URL" not in os.environ and _env.exists():
    m = re.search(r"^DATABASE_URL=(.*)/world_pulse\s*$", _env.read_text(encoding="utf-8"), re.M)
    if m:
        os.environ["WP_TEST_DATABASE_URL"] = f"{m.group(1)}/world_pulse_test"
os.environ["DATABASE_URL"] = os.environ.get("WP_TEST_DATABASE_URL", "sqlite:///./test.sqlite3")
os.environ["WP_ENV"] = "test"
os.environ["WP_DEV_OUTBOX_DIR"] = ""
os.environ["WP_AUTH_PROVIDER"] = "local"  # the Supabase path has its own tests with a fake
os.environ.setdefault("WP_SECRET_KEY", "x" * 48)

from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, get_engine  # noqa: E402
from app.mailer import EmailSendError, get_mailer  # noqa: E402
from app.main import create_app  # noqa: E402
from app.supabase_otp import get_supabase_otp  # noqa: E402


class RecordingMailer:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []
        self.fail = False

    def send_otp(self, to: str, code: str) -> None:
        if self.fail:
            raise EmailSendError("simulated failure")
        self.sent.append((to, code))

    @property
    def last_code(self) -> str:
        return self.sent[-1][1]


@pytest.fixture()
def mailer() -> RecordingMailer:
    return RecordingMailer()


@pytest.fixture()
def client(mailer: RecordingMailer):
    from app import models, news_models  # noqa: F401

    engine = get_engine()
    Base.metadata.drop_all(engine)
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    Base.metadata.create_all(engine)
    app = create_app(run_init=False)
    app.dependency_overrides[get_mailer] = lambda: mailer
    app.dependency_overrides[get_supabase_otp] = lambda: None
    with TestClient(app, base_url="http://testserver") as c:
        yield c
    Base.metadata.drop_all(engine)
