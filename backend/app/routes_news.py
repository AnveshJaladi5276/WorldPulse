"""Public read API for news (no sign-in needed).

GET /news/status                 counts by origin and the latest ingestion, so the UI can label data honestly
GET /news/taxonomy               regions, countries, categories
GET /news/articles               search + filters + sort + paging
GET /news/articles/{slug}
GET /news/events                 event clusters
GET /news/events/{id}
"""

from datetime import UTC, date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import String, and_, cast, exists, func, or_, select
from sqlalchemy.orm import Session

from .deps import DB
from .models import aware
from .news_models import Article, ArticleCountry, ArticleLink, Category, Country, Event, IngestionRun, Region, Source

router = APIRouter(prefix="/news", tags=["news"])


def _fuzzy(value: str | None, precision: str | None) -> dict | None:
    return {"value": value, "precision": precision} if value and precision else None


def serialize(db: Session, articles: list[Article]) -> list[dict]:
    """Articles in the frontend's Story shape (plus origin / publishedAt / author)."""
    if not articles:
        return []
    ids = [a.id for a in articles]
    countries: dict[int, list[str]] = {}
    for ac in db.scalars(select(ArticleCountry).where(ArticleCountry.article_id.in_(ids)).order_by(ArticleCountry.position)):
        countries.setdefault(ac.article_id, []).append(ac.country_code)
    links: dict[int, list[dict]] = {}
    rows = db.execute(
        select(ArticleLink, Source.name).join(Source, Source.id == ArticleLink.source_id).where(ArticleLink.article_id.in_(ids)).order_by(ArticleLink.position)
    )
    for link, publisher in rows:
        links.setdefault(link.article_id, []).append({"publisher": publisher, "url": link.url, "kind": link.kind})
    out = []
    for a in articles:
        item = {
            "id": a.slug,
            "headline": a.headline,
            "summary": a.summary,
            "category": a.category_slug,
            "countries": countries.get(a.id, []),
            "date": _fuzzy(a.date_value, a.date_precision),
            "sources": links.get(a.id, []),
            "topics": a.topics or [],
            "significance": a.significance,
            "impact": a.impact,
            "origin": a.origin,
        }
        if a.end_value:
            item["endDate"] = _fuzzy(a.end_value, a.end_precision)
        if a.image_id:
            item["image"] = {"id": a.image_id, "illustrative": a.image_illustrative}
        if a.event_id:
            item["eventId"] = a.event_id
        if a.published_at:
            item["publishedAt"] = aware(a.published_at).astimezone(UTC).isoformat()
        if a.author:
            item["author"] = a.author
        out.append(item)
    return out


def event_json(e: Event) -> dict:
    return {
        "id": e.id,
        "title": e.title,
        "overview": e.overview,
        "category": e.category_slug,
        "countries": e.countries,
        "timeline": e.timeline,
        "keyPoints": e.key_points,
        "whyItMatters": e.why_it_matters,
        "related": e.related,
    }


@router.get("/status")
def news_status(db: DB):
    counts = dict(db.execute(select(Article.origin, func.count()).group_by(Article.origin)).all())
    return {
        "curated": counts.get("curated", 0),
        "ingested": counts.get("ingested", 0),
        "latestPublishedAt": (lambda v: v.isoformat() if v else None)(db.scalar(select(func.max(Article.published_at)))),
        "lastIngestionAt": (lambda v: v.isoformat() if v else None)(db.scalar(select(func.max(IngestionRun.received_at)))),
    }


@router.get("/taxonomy")
def taxonomy(db: DB):
    return {
        "regions": [{"id": r.id, "name": r.name, "blurb": r.blurb} for r in db.scalars(select(Region))],
        "countries": [{"code": c.code, "name": c.name, "region": c.region_id} for c in db.scalars(select(Country).order_by(Country.name))],
        "categories": [
            {"slug": c.slug, "name": c.name, "short": c.short, "description": c.description, "related": c.related}
            for c in db.scalars(select(Category).order_by(Category.position))
        ],
    }


@router.get("/articles")
def list_articles(
    db: DB,
    q: Annotated[str | None, Query(max_length=200)] = None,
    category: str | None = None,
    country: str | None = None,
    region: str | None = None,
    origin: Literal["curated", "ingested"] | None = None,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    sort: Literal["newest", "oldest", "significance"] = "newest",
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    conds = []
    if category:
        conds.append(Article.category_slug == category)
    if origin:
        conds.append(Article.origin == origin)
    if country:
        conds.append(exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == country))
    if region:
        conds.append(
            exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == Country.code, Country.region_id == region)
        )
    # Ranges match any overlap, so "July 2010" is found by a search for 15 July 2010.
    if date_from:
        conds.append(Article.date_end >= date_from)
    if date_to:
        conds.append(Article.date_start <= date_to)
    for term in (q or "").split():
        like = f"%{term}%"
        conds.append(
            or_(
                Article.headline.ilike(like),
                Article.summary.ilike(like),
                cast(Article.topics, String).ilike(like),
                exists().where(Category.slug == Article.category_slug, Category.name.ilike(like)),
                exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == Country.code, Country.name.ilike(like)),
                exists().where(ArticleLink.article_id == Article.id, ArticleLink.source_id == Source.id, Source.name.ilike(like)),
            )
        )
    where = and_(*conds) if conds else True
    order = {
        "newest": (Article.date_end.desc(), Article.published_at.desc().nulls_last(), Article.id.desc()),
        "oldest": (Article.date_start.asc(), Article.id.asc()),
        "significance": ((Article.significance + Article.impact).desc(), Article.date_end.desc(), Article.id.desc()),
    }[sort]
    total = db.scalar(select(func.count()).select_from(Article).where(where))
    rows = list(db.scalars(select(Article).where(where).order_by(*order).limit(limit).offset(offset)))
    return {"total": total, "items": serialize(db, rows)}


@router.get("/articles/{slug}")
def get_article(slug: str, db: DB):
    a = db.scalar(select(Article).where(Article.slug == slug))
    if a is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such story.")
    return serialize(db, [a])[0]


@router.get("/events")
def list_events(db: DB):
    return {"items": [event_json(e) for e in db.scalars(select(Event).order_by(Event.position, Event.id))]}


@router.get("/events/{event_id}")
def get_event(event_id: str, db: DB):
    e = db.get(Event, event_id)
    if e is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such event.")
    return event_json(e)
