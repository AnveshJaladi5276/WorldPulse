"""Database engine and sessions (SQLAlchemy 2, PostgreSQL via the pure-Python pg8000 driver)."""

from collections.abc import Iterator
from functools import lru_cache
from pathlib import Path

from sqlalchemy import Engine, create_engine, inspect
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


@lru_cache
def get_engine() -> Engine:
    return create_engine(get_settings().database_url, pool_pre_ping=True)


@lru_cache
def _session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = _session_factory()()
    try:
        yield db
    finally:
        db.close()


BACKEND_DIR = Path(__file__).resolve().parent.parent
BASELINE = "0001"


def alembic_config(connection=None):
    """Alembic settings for programmatic runs (the URL always comes from the app settings)."""
    from alembic.config import Config

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.attributes["configure_logger"] = False
    if connection is not None:
        cfg.attributes["connection"] = connection
    return cfg


def init_db(engine: Engine | None = None) -> None:
    """Bring the schema up to date with the migrations in backend/migrations.

    A database created before migrations existed (tables present, no alembic_version) is first
    marked as the baseline, which matches it exactly; then every later migration runs. Migrations
    only add tables and columns and fill them in: nothing is dropped.
    """
    from alembic import command

    from . import models, news_models  # noqa: F401  (registers the tables)

    with (engine or get_engine()).begin() as conn:
        cfg = alembic_config(conn)
        tables = set(inspect(conn).get_table_names())
        if "alembic_version" not in tables and "articles" in tables:
            command.stamp(cfg, BASELINE)
        command.upgrade(cfg, "head")
