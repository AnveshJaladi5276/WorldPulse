"""World Pulse API. Run:  .venv\\Scripts\\python -m uvicorn app.main:app --port 8000"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import init_db
from .routes_auth import router as auth_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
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

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
