"""Public read API for news (no sign-in needed).

GET /news/status                 counts by origin and the latest ingestion, so the UI can label data honestly
GET /news/taxonomy               regions (continents and subregions), countries, places, organisations,
                                 categories (nested via `parent`), aliases
GET /news/articles               search + filters + sort + paging
GET /news/articles/{slug}
GET /news/publishers             publishers with their type and story counts
GET /news/events                 event clusters
GET /news/events/{id}
"""

from datetime import UTC, date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import String, and_, cast, exists, false, func, or_, select
from sqlalchemy.orm import Session

from .deps import DB
from .models import aware
from . import geo as geo_mod
from . import sources as src_mod
from . import taxonomy as tax_mod
from .news_models import (
    Article, ArticleCategory, ArticleCountry, ArticleLink, ArticleOrganisation, ArticlePlace, Category, CategoryAlias, Country, Event,
    IngestionRun, Organisation, Place, Region, Source,
)

router = APIRouter(prefix="/news", tags=["news"])


def _fuzzy(value: str | None, precision: str | None) -> dict | None:
    return {"value": value, "precision": precision} if value and precision else None


def serialize(db: Session, articles: list[Article]) -> list[dict]:
    """Articles in the frontend's Story shape (plus origin / publishedAt / author)."""
    if not articles:
        return []
    ids = [a.id for a in articles]
    tax = tax_mod.load(db)
    cats: dict[int, dict[str, list[str]]] = {}
    for ac in db.scalars(select(ArticleCategory).where(ArticleCategory.article_id.in_(ids)).order_by(ArticleCategory.position)):
        slug = tax.resolve(ac.category_slug) or ac.category_slug
        cats.setdefault(ac.article_id, {"secondary": [], "sub": []})
        if ac.role in ("secondary", "sub") and slug not in cats[ac.article_id][ac.role]:
            cats[ac.article_id][ac.role].append(slug)
    countries: dict[int, list[str]] = {}
    for ac in db.scalars(select(ArticleCountry).where(ArticleCountry.article_id.in_(ids)).order_by(ArticleCountry.position)):
        countries.setdefault(ac.article_id, []).append(ac.country_code)
    places: dict[int, list[str]] = {}
    for ap in db.scalars(select(ArticlePlace).where(ArticlePlace.article_id.in_(ids)).order_by(ArticlePlace.position)):
        places.setdefault(ap.article_id, []).append(ap.place_id)
    orgs: dict[int, list[str]] = {}
    for ao in db.scalars(select(ArticleOrganisation).where(ArticleOrganisation.article_id.in_(ids)).order_by(ArticleOrganisation.position)):
        orgs.setdefault(ao.article_id, []).append(ao.organisation_id)
    links: dict[int, list[dict]] = {}
    rows = db.execute(
        select(ArticleLink, Source.name, Source.publisher_type)
        .join(Source, Source.id == ArticleLink.source_id)
        .where(ArticleLink.article_id.in_(ids))
        .order_by(ArticleLink.position)
    )
    for link, publisher, ptype in rows:
        links.setdefault(link.article_id, []).append(src_mod.link_json(link, publisher, ptype))
    out = []
    for a in articles:
        item = {
            "id": a.slug,
            "headline": a.headline,
            "summary": a.summary,
            # Older slugs are reported as the category they mean now.
            "category": tax.resolve(a.category_slug) or a.category_slug,
            "secondary": cats.get(a.id, {}).get("secondary", []),
            "subcategories": cats.get(a.id, {}).get("sub", []),
            "countries": countries.get(a.id, []),
            "places": places.get(a.id, []),
            "organisations": orgs.get(a.id, []),
            "date": _fuzzy(a.date_value, a.date_precision),
            "sources": links.get(a.id, []),
            "sourceStatus": src_mod.status(links.get(a.id, [])),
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


def _drop_none(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None and v != []}


def place_json(p: Place) -> dict:
    return _drop_none(
        {"id": p.id, "name": p.name, "kind": p.kind, "label": p.label, "country": p.country_code, "parent": p.parent_id,
         "isoCode": p.iso_code, "lat": p.lat, "lon": p.lon, "aliases": p.aliases or [], "origin": p.origin}
    )


@router.get("/taxonomy")
def taxonomy(db: DB):
    return {
        # Continents first, then UN M49 subregions (kind "subregion", parent = the continent).
        "regions": [
            _drop_none({"id": r.id, "name": r.name, "blurb": r.blurb, "kind": r.kind, "parent": r.parent_id})
            for r in db.scalars(select(Region).order_by(Region.parent_id.is_not(None), Region.position))
        ],
        "countries": [
            _drop_none(
                {"code": c.code, "name": c.name, "region": c.region_id, "subregion": c.subregion_id, "alpha3": c.alpha3, "m49": c.m49,
                 "independent": c.independent, "kind": c.kind, "aliases": c.aliases or []}
            )
            for c in db.scalars(select(Country).order_by(Country.name))
        ],
        # Places below the country (states first, so parents precede their cities) and organisations.
        "places": [place_json(p) for p in db.scalars(select(Place).order_by(Place.kind != "state", Place.country_code, Place.name))],
        "organisations": [
            _drop_none({"id": o.id, "name": o.name, "acronym": o.acronym, "kind": o.kind, "aliases": o.aliases or [], "origin": o.origin})
            for o in db.scalars(select(Organisation).order_by(Organisation.name))
        ],
        # Active categories only; top level first. A subcategory has `parent`.
        "categories": [
            {"slug": c.slug, "name": c.name, "short": c.short, "description": c.description, "related": c.related}
            | ({"parent": c.parent_slug} if c.parent_slug else {})
            for c in db.scalars(select(Category).where(Category.active).order_by(Category.parent_slug.is_not(None), Category.position))
        ],
        "aliases": [{"alias": a.alias, "to": a.category_slug} for a in db.scalars(select(CategoryAlias).order_by(CategoryAlias.alias))],
    }


@router.get("/articles")
def list_articles(
    db: DB,
    q: Annotated[str | None, Query(max_length=200)] = None,
    category: str | None = None,
    subcategory: str | None = None,
    country: str | None = None,
    region: str | None = None,
    place: str | None = None,
    organisation: str | None = None,
    publisher: Annotated[str | None, Query(max_length=160)] = None,
    verification: Literal["verified", "partly-verified", "needs-verification"] | None = None,
    origin: Literal["curated", "ingested"] | None = None,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    sort: Literal["newest", "oldest", "significance"] = "newest",
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    conds = []
    tax = tax_mod.load(db)
    # A category matches the primary, a secondary category, or any subcategory below it; old slugs
    # (aliases) work; an unknown slug matches nothing.
    for wanted in (category, subcategory):
        if wanted:
            slugs = tax.matching(wanted)
            conds.append(exists().where(ArticleCategory.article_id == Article.id, ArticleCategory.category_slug.in_(slugs)) if slugs else false())
    if origin:
        conds.append(Article.origin == origin)
    geo = geo_mod.load(db) if (country or place or organisation or q) else None
    # Unknown values match nothing (never everything).
    if country:
        code = geo.country(country)
        conds.append(exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == code) if code else false())
    if region:  # a continent or a subregion
        conds.append(
            exists().where(
                ArticleCountry.article_id == Article.id, ArticleCountry.country_code == Country.code,
                or_(Country.region_id == region, Country.subregion_id == region),
            )
        )
    if place:  # the place or anything inside it
        ids = geo.place_and_below(place) if place in geo.place_parent else set()
        conds.append(exists().where(ArticlePlace.article_id == Article.id, ArticlePlace.place_id.in_(ids)) if ids else false())
    if organisation:
        oid = geo.organisation(organisation)
        conds.append(exists().where(ArticleOrganisation.article_id == Article.id, ArticleOrganisation.organisation_id == oid) if oid else false())
    if publisher:  # any link from that publisher (name, any case)
        conds.append(exists().where(ArticleLink.article_id == Article.id, ArticleLink.source_id == Source.id, func.lower(Source.name) == publisher.lower()))
    if verification:  # from the original (non-background) sources
        original = and_(ArticleLink.article_id == Article.id, ArticleLink.role != "background")
        checked = and_(ArticleLink.verification == "verified", ArticleLink.checked_on.is_not(None))
        has_verified = exists().where(original, checked)
        has_unverified = exists().where(original, ~checked)
        conds.append(
            {"needs-verification": ~has_verified, "verified": and_(has_verified, ~has_unverified), "partly-verified": and_(has_verified, has_unverified)}[verification]
        )
    # Ranges match any overlap, so "July 2010" is found by a search for 15 July 2010.
    if date_from:
        conds.append(Article.date_end >= date_from)
    if date_to:
        conds.append(Article.date_start <= date_to)
    for term in (q or "").split():
        like = f"%{term}%"
        # Places named like the term (or with such an alias), and every place inside them.
        named = set(db.scalars(select(Place.id).where(or_(Place.name.ilike(like), cast(Place.aliases, String).ilike(like)))))
        in_named = set().union(*(geo.place_and_below(pid) for pid in named)) if named else set()
        conds.append(
            or_(
                Article.headline.ilike(like),
                Article.summary.ilike(like),
                cast(Article.topics, String).ilike(like),
                exists().where(ArticleCategory.article_id == Article.id, ArticleCategory.category_slug == Category.slug, Category.name.ilike(like)),
                exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == Country.code, Country.name.ilike(like)),
                exists().where(ArticlePlace.article_id == Article.id, ArticlePlace.place_id.in_(in_named)) if in_named else false(),
                exists().where(
                    ArticleOrganisation.article_id == Article.id, ArticleOrganisation.organisation_id == Organisation.id,
                    or_(Organisation.name.ilike(like), Organisation.acronym.ilike(like)),
                ),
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


@router.get("/publishers")
def publishers(db: DB):
    """Every publisher with its type and how many stories link to it, as an original source or as background."""
    rows = db.execute(
        select(Source, ArticleLink.role, func.count(func.distinct(ArticleLink.article_id)))
        .join(ArticleLink, ArticleLink.source_id == Source.id, isouter=True)
        .group_by(Source.id, ArticleLink.role)
    ).all()
    out: dict[int, dict] = {}
    for src, role, n in rows:
        p = out.setdefault(
            src.id,
            _drop_none({"name": src.name, "type": src.publisher_type, "homepage": src.homepage, "country": src.country_code})
            | {"stories": 0, "background": 0},
        )
        if role == "background":
            p["background"] += n
        elif role:
            p["stories"] += n
    return sorted(out.values(), key=lambda p: (-p["stories"], -p["background"], p["name"].lower()))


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
