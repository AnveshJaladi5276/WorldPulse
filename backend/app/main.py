"""World Pulse API. Run:  .venv\\Scripts\\python -m uvicorn app.main:app --port 8000"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import _session_factory, init_db
from .news_seed import seed_curated
from .routes_auth import router as auth_router
from .routes_discovery import automation as discovery_automation
from .routes_discovery import router as discovery_router
from .routes_ingest import router as ingest_router
from .routes_me import router as me_router
from .routes_news import router as news_router
from .search_index import index_missing

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    if get_settings().wp_seed_curated:
        with _session_factory()() as db:
            seed_curated(db)
    with _session_factory()() as db:
        index_missing(db)
    yield


def create_app(*, run_init: bool = True) -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="World Pulse API",
        lifespan=lifespan if run_init else None,
        docs_url=None if settings.wp_env == "production" else "/docs",
        redoc_url=None,
        openapi_url=None if settings.wp_env == "production" else "/openapi.json",
    )
    # The site normally calls the API through its own /api proxy (same origin); this allows direct calls too.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.wp_frontend_origin],
        allow_credentials=True,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )
    app.include_router(auth_router)
    app.include_router(news_router)
    app.include_router(discovery_router)
    app.include_router(discovery_automation)
    app.include_router(me_router)
    app.include_router(ingest_router)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
