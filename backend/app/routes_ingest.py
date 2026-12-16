"""Ingestion API for automation (n8n). n8n never writes to the database; it submits here.

POST /ingest/articles   Authorization: Bearer <WP_INGEST_TOKEN>
    { "workflow": "WP-02 RSS Collector", "runId": "<n8n execution id>", "articles": [ {...}, ... ] }
    → 200 { run, results: [ { index, status: created | duplicate | rejected, id?, reason? } ] }
GET  /ingest/runs       recent runs (same token)

Each article is validated on its own, so one bad record never sinks the batch. Re-sending the same
link is safe: it is matched by its normalised URL and reported as a duplicate (idempotent).
Only a title, a short snippet and metadata are stored — never full article text.
"""

import hashlib
import hmac
import html
import re
from datetime import UTC, datetime, timedelta
from typing import Annotated
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import AwareDatetime, BaseModel, Field, ValidationError, field_validator
from sqlalchemy import select

from .config import Settings, get_settings
from .deps import DB
from .news_models import Article, ArticleCountry, ArticleLink, Category, Country, Event, IngestionRun
from .news_seed import source_for

router = APIRouter(prefix="/ingest", tags=["ingest"])

MAX_BATCH = 100
SUMMARY_MAX = 600
TRACKING = re.compile(r"^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|igshid|ref|cmpid)$", re.I)
TAGS = re.compile(r"<[^>]+>")
SPACE = re.compile(r"\s+")


def require_automation(settings: Annotated[Settings, Depends(get_settings)], authorization: Annotated[str | None, Header()] = None) -> None:
    token = settings.wp_ingest_token
    if len(token) < 32:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Ingestion is not configured.")
    given = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(given.encode(), token.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid ingestion token.")


Automation = Annotated[None, Depends(require_automation)]


def clean_text(value: str) -> str:
    """Plain text from a feed field: tags removed, entities decoded, whitespace collapsed."""
    return SPACE.sub(" ", html.unescape(TAGS.sub(" ", value))).strip()


def canonical_url(raw: str) -> str:
    parts = urlsplit(raw.strip())
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        raise ValueError("url must be an http(s) link")
    if parts.username or parts.password:
        raise ValueError("url must not contain credentials")
    host = parts.hostname.lower()
    port = parts.port
    netloc = host if port in (None, 80, 443) else f"{host}:{port}"
    path = parts.path or "/"
    if len(path) > 1:
        path = path.rstrip("/")
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not TRACKING.match(k)])
    url = urlunsplit((parts.scheme.lower(), netloc, path, query, ""))
    if len(url) > 1000:
        raise ValueError("url is too long")
    return url


class SourceIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    homepage: str | None = Field(default=None, max_length=500)


class ArticleIn(BaseModel):
    url: str = Field(max_length=2000)
    title: str = Field(min_length=1, max_length=1000)
    summary: str = Field(default="", max_length=20000)
    publishedAt: AwareDatetime
    source: SourceIn
    category: str = Field(max_length=64)
    countries: list[str] = Field(default_factory=list, max_length=10)
    topics: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=10)
    author: str | None = Field(default=None, max_length=200)
    language: str | None = Field(default=None, max_length=12)
    significance: int = Field(default=2, ge=1, le=5)
    impact: int = Field(default=2, ge=1, le=5)
    eventId: str | None = Field(default=None, max_length=80)

    @field_validator("publishedAt")
    @classmethod
    def _sane_time(cls, v: datetime) -> datetime:
        now = datetime.now(UTC)
        if v > now + timedelta(minutes=10):
            raise ValueError("publishedAt is in the future")
        if v.year < 1900:
            raise ValueError("publishedAt is before 1900")
        return v


class BatchIn(BaseModel):
    workflow: str = Field(min_length=1, max_length=80)
    runId: str | None = Field(default=None, max_length=120)
    articles: list[dict] = Field(max_length=MAX_BATCH)


def _reason(err: ValidationError) -> str:
    first = err.errors()[0]
    where = ".".join(str(p) for p in first["loc"]) or "article"
    return f"{where}: {first['msg']}"[:300]


@router.post("/articles")
def ingest_articles(body: BatchIn, db: DB, _: Automation):
    categories = set(db.scalars(select(Category.slug)))
    countries = set(db.scalars(select(Country.code)))
    run = IngestionRun(workflow=body.workflow, external_run_id=body.runId, received=len(body.articles))
    db.add(run)
    db.flush()

    results: list[dict] = []
    seen: dict[str, str] = {}
    for index, raw in enumerate(body.articles):
        try:
            item = ArticleIn.model_validate(raw)
            url = canonical_url(item.url)
            title = clean_text(item.title)[:300]
            if not title:
                raise ValueError("title is empty")
            if item.category not in categories:
                raise ValueError(f"unknown category {item.category!r}")
            codes = list(dict.fromkeys(c.upper() for c in item.countries))
            unknown = [c for c in codes if c not in countries]
            if unknown:
                raise ValueError(f"unknown country {unknown[0]!r}")
            if item.eventId and db.get(Event, item.eventId) is None:
                raise ValueError(f"unknown event {item.eventId!r}")
        except ValidationError as e:
            results.append({"index": index, "status": "rejected", "reason": _reason(e)})
            continue
        except ValueError as e:
            results.append({"index": index, "status": "rejected", "reason": str(e)[:300]})
            continue

        existing = seen.get(url) or db.scalar(select(Article.slug).where(Article.canonical_url == url))
        if existing:
            results.append({"index": index, "status": "duplicate", "id": existing})
            continue

        summary = clean_text(item.summary)
        if len(summary) > SUMMARY_MAX:
            summary = summary[:SUMMARY_MAX].rsplit(" ", 1)[0] + "…"
        day = item.publishedAt.astimezone(UTC).date()
        slug = "n-" + hashlib.sha256(url.encode()).hexdigest()[:16]
        art = Article(
            slug=slug, headline=title, summary=summary, category_slug=item.category,
            date_value=day.isoformat(), date_precision="day", date_start=day, date_end=day,
            topics=list(dict.fromkeys(clean_text(t) for t in item.topics if clean_text(t))),
            significance=item.significance, impact=item.impact, event_id=item.eventId, origin="ingested",
            canonical_url=url, published_at=item.publishedAt, author=clean_text(item.author) if item.author else None,
            language=item.language, ingestion_run_id=run.id,
        )
        db.add(art)
        db.flush()
        for i, code in enumerate(codes):
            db.add(ArticleCountry(article_id=art.id, country_code=code, position=i))
        src = source_for(db, clean_text(item.source.name), "publisher", item.source.homepage)
        db.add(ArticleLink(article_id=art.id, source_id=src.id, url=url, kind="publisher", position=0))
        seen[url] = slug
        results.append({"index": index, "status": "created", "id": slug})

    run.created = sum(r["status"] == "created" for r in results)
    run.duplicates = sum(r["status"] == "duplicate" for r in results)
    run.rejected = sum(r["status"] == "rejected" for r in results)
    run.problems = [{"index": r["index"], "reason": r["reason"]} for r in results if r["status"] == "rejected"]
    db.commit()
    return {"run": _run_json(run), "results": results}


def _run_json(r: IngestionRun) -> dict:
    return {
        "id": r.id, "workflow": r.workflow, "runId": r.external_run_id, "receivedAt": r.received_at.isoformat() if r.received_at else None,
        "received": r.received, "created": r.created, "duplicates": r.duplicates, "rejected": r.rejected, "problems": r.problems,
    }


@router.get("/runs")
def list_runs(db: DB, _: Automation, limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return {"items": [_run_json(r) for r in db.scalars(select(IngestionRun).order_by(IngestionRun.id.desc()).limit(limit))]}
