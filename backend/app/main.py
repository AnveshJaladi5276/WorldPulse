"""World Pulse API. Run:  .venv\\Scripts\\python -m uvicorn app.main:app --port 8000"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routes_auth import router as auth_router
from .routes_discovery import automation as discovery_automation
from .routes_discovery import router as discovery_router
from .routes_ingest import router as ingest_router
from .routes_me import router as me_router
from .routes_news import router as news_router
from .setup_db import setup_database

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


class ApiPrefix:
    """Serves every route under /api as well: Vercel passes /api/* on with the prefix still there."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/api/"):
            scope = scope | {"path": scope["path"][4:], "raw_path": (scope.get("raw_path") or scope["path"].encode())[4:]}
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # One long-running server sets its database up as it starts. Serverless copies start many times
    # a day, also several at once, so there it is a separate step: python -m app.setup_db
    if not get_settings().wp_serverless:
        setup_database()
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
    app.add_middleware(ApiPrefix)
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
