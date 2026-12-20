"""Prepares the database: schema migrations, curated stories, search index. Safe to run again.

A normal server does this as it starts. On serverless hosting run it once per release, from
backend/, with DATABASE_URL pointing at the database to prepare:  python -m app.setup_db
"""

import logging

from .config import get_settings
from .db import _session_factory, get_engine, init_db
from .news_seed import seed_curated
from .search_index import index_missing


def setup_database() -> None:
    init_db()
    with _session_factory()() as db:
        if get_settings().wp_seed_curated:
            seed_curated(db)
        index_missing(db)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    url = get_engine().url
    print(f"Preparing database {url.database} on {url.host} ...")
    setup_database()
    print("Done.")
