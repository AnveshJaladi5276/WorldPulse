"""Serverless hosting: starting up never touches the database, connections stay few, /api works."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main, setup_db
from app.config import Settings, get_settings
from app.db import engine_options

ROOT = Path(__file__).resolve().parents[2]
REMOTE = "postgresql://u:p@pooler.example.com:6543/postgres"


def settings(**kw) -> Settings:
    return Settings(_env_file=None, **{"database_url": REMOTE, "wp_secret_key": "x" * 48} | kw)


@pytest.fixture()
def starts(monkeypatch):
    """Starts the real app with the given environment and says how often it set up the database."""
    calls = []
    monkeypatch.setattr(main, "setup_database", lambda: calls.append(1))

    def start(**env) -> int:
        for name in ("VERCEL", "WP_SERVERLESS"):
            monkeypatch.delenv(name, raising=False)
        for name, value in env.items():
            monkeypatch.setenv(name, value)
        get_settings.cache_clear()
        calls.clear()
        with TestClient(main.create_app()) as c:
            assert c.get("/health").status_code == 200
        return len(calls)

    yield start
    monkeypatch.undo()
    get_settings.cache_clear()


def test_a_normal_server_sets_up_its_database_at_startup(starts):
    assert starts() == 1


@pytest.mark.parametrize("env", [{"VERCEL": "1"}, {"WP_SERVERLESS": "true"}])
def test_serverless_startup_never_sets_up_the_database(starts, env):
    assert starts(**env) == 0


def test_serverless_startup_opens_no_connection_at_all(starts, monkeypatch):
    def refuse(*_a, **_k):
        raise AssertionError("startup used the database")

    for name in ("init_db", "_session_factory", "get_engine"):
        monkeypatch.setattr(setup_db, name, refuse)
    monkeypatch.setattr(main, "setup_database", setup_db.setup_database)
    with pytest.raises(AssertionError):
        starts()  # the guard works: a normal start does use it
    starts(VERCEL="1")


def test_a_normal_server_keeps_its_connection_settings():
    assert engine_options(settings(wp_env="test")) == {"pool_pre_ping": True}


def test_serverless_connections_are_few_bounded_and_encrypted(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    o = engine_options(settings())
    assert o["pool_size"] + o["max_overflow"] <= 5
    assert o["pool_pre_ping"] and o["pool_timeout"] <= 10 and o["pool_recycle"] <= 300
    assert o["connect_args"] == {"timeout": 15, "ssl_context": True}
    local = engine_options(settings(database_url="postgresql://u:p@127.0.0.1/x"))
    assert "ssl_context" not in local["connect_args"]


@pytest.mark.parametrize("path,status", [("/health", 200), ("/auth/me", 401), ("/me/pulse", 401), ("/news/taxonomy", 200), ("/ingest/runs", None), ("/nope", 404)])
def test_every_route_answers_with_and_without_the_api_prefix(client, path, status):
    plain, prefixed = client.get(path), client.get(f"/api{path}")
    assert plain.status_code == prefixed.status_code
    assert plain.json() == prefixed.json()
    if status:
        assert plain.status_code == status


def test_vercel_sends_api_to_fastapi_and_the_rest_to_next():
    cfg = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert [(r["source"], r["destination"]["service"]) for r in cfg["rewrites"]] == [("/api/(.*)", "api"), ("/(.*)", "web")]
    assert cfg["services"]["api"]["entrypoint"] == "app.main:app"
    assert cfg["services"]["web"]["bindings"][0]["env"] == "WP_API_ORIGIN"
