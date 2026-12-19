"""Requests for older news that the archive is missing.

For the site:
POST /news/discovery             { query }  → the request (signed-in readers; the same search is stored once)
GET  /news/discovery/{id}        its status: waiting | running | done | failed

For the future n8n workflow (same bearer token as /ingest):
GET  /ingest/discovery?status=waiting     what to look for
POST /ingest/discovery/{id}               { status: running | done | failed, message? }
It then sends what it found to POST /ingest/articles with `discoveryId`, like any other articles.
"""

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from . import discovery
from .config import Settings, get_settings
from .deps import DB, CurrentUser
from .models import aware, utcnow
from .news_models import DiscoveryRequest
from .routes_ingest import Automation

router = APIRouter(prefix="/news/discovery", tags=["discovery"])
automation = APIRouter(prefix="/ingest/discovery", tags=["discovery"])

MAX_OPEN = 200
ASK_AGAIN_AFTER = timedelta(hours=24)

Text = Annotated[str, Field(min_length=1, max_length=300)]


class QueryIn(BaseModel):
    """The `discovery.query` of a search response, sent back unchanged."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    q: Text | None = None
    date_from: date | None = Field(default=None, alias="from")
    date_to: date | None = Field(default=None, alias="to")
    dateField: Literal["published", "event"] | None = None
    monthDay: Annotated[str, Field(pattern=r"^\d{2}-\d{2}$")] | None = None
    years: Annotated[list[int], Field(max_length=4)] | None = None
    category: Text | None = None
    subcategory: Text | None = None
    country: Text | None = None
    region: Text | None = None
    place: Text | None = None
    organisation: Text | None = None
    event: Text | None = None
    publisher: Text | None = None

    @model_validator(mode="after")
    def _something(self):
        if not self.model_dump(exclude_none=True):
            raise ValueError("the search is empty")
        return self


class AskIn(BaseModel):
    query: QueryIn


class UpdateIn(BaseModel):
    status: Literal["running", "done", "failed"]
    message: str | None = Field(default=None, max_length=300)


@router.post("")
def ask(body: AskIn, db: DB, _: CurrentUser, settings: Annotated[Settings, Depends(get_settings)]):
    if not settings.wp_discovery_enabled:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Searching publishers for older news isn't connected yet.")
    query = body.query.model_dump(mode="json", by_alias=True, exclude_none=True)
    found = discovery.find(db, query)
    if found:
        # A failed search, or one that finished a day ago, may be tried again.
        if found.status == "failed" or (found.status == "done" and utcnow() - aware(found.updated_at) > ASK_AGAIN_AFTER):
            found.status, found.message, found.updated_at = "waiting", None, utcnow()
            db.commit()
        return discovery.to_json(found)
    still_open = db.scalar(select(func.count()).select_from(DiscoveryRequest).where(DiscoveryRequest.status.in_(("waiting", "running"))))
    if still_open >= MAX_OPEN:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="Many searches are already waiting. Please try again later.")
    r = DiscoveryRequest(key=discovery.key_of(query), query=query, status="waiting")
    db.add(r)
    try:
        db.commit()
    except IntegrityError:  # someone asked for the same thing at the same moment
        db.rollback()
        r = discovery.find(db, query)
    return discovery.to_json(r)


def _get(db, request_id: int) -> DiscoveryRequest:
    r = db.get(DiscoveryRequest, request_id)
    if r is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such request.")
    return r


@router.get("/{request_id}")
def get_request(request_id: int, db: DB):
    return discovery.to_json(_get(db, request_id))


@automation.get("")
def list_requests(
    db: DB,
    _: Automation,
    wanted: Annotated[Literal["waiting", "running", "done", "failed"], Query(alias="status")] = "waiting",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    rows = db.scalars(select(DiscoveryRequest).where(DiscoveryRequest.status == wanted).order_by(DiscoveryRequest.updated_at, DiscoveryRequest.id).limit(limit))
    return {"items": [discovery.to_json(r) for r in rows]}


@automation.post("/{request_id}")
def update_request(request_id: int, body: UpdateIn, db: DB, _: Automation):
    r = _get(db, request_id)
    r.status, r.message, r.updated_at = body.status, body.message, utcnow()
    db.commit()
    return discovery.to_json(r)
