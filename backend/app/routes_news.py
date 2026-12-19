"""Public read API for news (no sign-in needed).

GET /news/status                 counts by origin and the latest ingestion, so the UI can label data honestly
GET /news/taxonomy               regions (continents and subregions), countries, places, organisations,
                                 categories (nested via `parent`), aliases
GET /news/latest                 the default feed: published in the last 3 calendar days, newest first
GET /news/search                 historical search over the whole archive, paged
GET /news/facets                 story counts per country, region, place, organisation, category, year
GET /news/calendar               months of a year / days of a month that have stories
GET /news/articles               plain filtered list, or particular stories by id
GET /news/articles/{slug}/related
GET /news/articles/{slug}
GET /news/publishers             publishers with their type and story counts
GET /news/events                 event clusters
GET /news/events/{id}
"""

from calendar import monthrange
from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import Field
from sqlalchemy import and_, case, exists, extract, false, func, literal, or_, select
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .deps import DB
from .models import aware
from . import discovery, search_index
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
            # False: no event date is known, `date` only repeats the publication day.
            "eventDated": a.event_dated,
        }
        if a.discovery_id:
            item["discoveryId"] = a.discovery_id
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


LATEST_DAYS = 3


class Filters:
    """The filters every news list understands. Unknown values match nothing (never everything)."""

    def __init__(
        self,
        category: str | None = None,
        subcategory: str | None = None,
        country: str | None = None,
        region: str | None = None,
        place: str | None = None,
        organisation: str | None = None,
        event: str | None = None,
        publisher: Annotated[str | None, Query(max_length=160)] = None,
        verification: Literal["verified", "partly-verified", "needs-verification"] | None = None,
        origin: Literal["curated", "ingested"] | None = None,
    ):
        self.category, self.subcategory, self.country, self.region = category, subcategory, country, region
        self.place, self.organisation, self.event, self.publisher = place, organisation, event, publisher
        self.verification, self.origin = verification, origin

    def asked(self) -> dict[str, str]:
        """What is being looked for (not how the results are narrowed), for a discovery request."""
        return {k: v for k, v in vars(self).items() if v and k not in ("verification", "origin")}

    def conditions(self, db: Session) -> list:
        conds = []
        tax = tax_mod.load(db) if (self.category or self.subcategory) else None
        # A category matches the primary, a secondary category, or any subcategory below it; old
        # slugs (aliases) work.
        for wanted in (self.category, self.subcategory):
            if wanted:
                slugs = tax.matching(wanted)
                conds.append(exists().where(ArticleCategory.article_id == Article.id, ArticleCategory.category_slug.in_(slugs)) if slugs else false())
        if self.origin:
            conds.append(Article.origin == self.origin)
        if self.event:
            conds.append(Article.event_id == self.event)
        geo = geo_mod.load(db) if (self.country or self.place or self.organisation) else None
        if self.country:
            code = geo.country(self.country)
            conds.append(exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code == code) if code else false())
        if self.region:  # a continent or a subregion
            conds.append(
                exists().where(
                    ArticleCountry.article_id == Article.id, ArticleCountry.country_code == Country.code,
                    or_(Country.region_id == self.region, Country.subregion_id == self.region),
                )
            )
        if self.place:  # the place or anything inside it
            ids = geo.place_and_below(self.place) if self.place in geo.place_parent else set()
            conds.append(exists().where(ArticlePlace.article_id == Article.id, ArticlePlace.place_id.in_(ids)) if ids else false())
        if self.organisation:
            oid = geo.organisation(self.organisation)
            conds.append(exists().where(ArticleOrganisation.article_id == Article.id, ArticleOrganisation.organisation_id == oid) if oid else false())
        if self.publisher:  # any link from that publisher (name, any case)
            conds.append(exists().where(ArticleLink.article_id == Article.id, ArticleLink.source_id == Source.id, func.lower(Source.name) == self.publisher.lower()))
        if self.verification:  # from the original (non-background) sources
            original = and_(ArticleLink.article_id == Article.id, ArticleLink.role != "background")
            checked = and_(ArticleLink.verification == "verified", ArticleLink.checked_on.is_not(None))
            has_verified = exists().where(original, checked)
            has_unverified = exists().where(original, ~checked)
            conds.append(
                {"needs-verification": ~has_verified, "verified": and_(has_verified, ~has_unverified), "partly-verified": and_(has_verified, has_unverified)}[self.verification]
            )
        return conds


DateField = Literal["any", "published", "event"]


def time_zone(tz: Annotated[str, Query(max_length=64)] = "UTC") -> ZoneInfo:
    try:
        return ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Unknown time zone.") from None


Zone = Annotated[ZoneInfo, Depends(time_zone)]


def published_between(start: date | None, end: date | None, tz: ZoneInfo):
    """Published on these calendar days, as the reader's clock shows them."""
    conds = [Article.published_at.is_not(None)]
    if start:
        conds.append(Article.published_at >= datetime.combine(start, time(), tz))
    if end:
        conds.append(Article.published_at < datetime.combine(end + timedelta(days=1), time(), tz))
    return and_(*conds)


def in_dates(start: date | None, end: date | None, tz: ZoneInfo, field: DateField):
    """Publication and event dates are separate. An event range matches any overlap, so "July 2010"
    is found by a search for 15 July 2010."""
    event = [Article.event_dated]
    if start:
        event.append(Article.date_end >= start)
    if end:
        event.append(Article.date_start <= end)
    if field == "published":
        return published_between(start, end, tz)
    return and_(*event) if field == "event" else or_(published_between(start, end, tz), and_(*event))


ORDER = {
    "newest": (Article.sort_at.desc(), Article.id.desc()),
    "oldest": (Article.sort_at.asc(), Article.id.asc()),
    "significance": ((Article.significance + Article.impact).desc(), Article.sort_at.desc(), Article.id.desc()),
}


def page_of(db: Session, conds: list, order, limit: int, offset: int) -> tuple[int, list[Article]]:
    total = db.scalar(select(func.count()).select_from(Article).where(*conds)) or 0
    rows = list(db.scalars(select(Article).where(*conds).order_by(*order).limit(limit).offset(offset))) if total > offset else []
    return total, rows


@router.get("/latest")
def latest(db: DB, tz: Zone, limit: Annotated[int, Query(ge=1, le=500)] = 200, offset: Annotated[int, Query(ge=0)] = 0):
    """The default feed: published today, yesterday or two days ago on the reader's calendar, newest
    first. Nothing older is ever added, however few there are."""
    today = datetime.now(tz).date()
    start = today - timedelta(days=LATEST_DAYS - 1)
    total, rows = page_of(db, [published_between(start, today, tz)], (Article.published_at.desc(), Article.id.desc()), limit, offset)
    return {"window": {"from": start.isoformat(), "to": today.isoformat(), "timeZone": tz.key}, "total": total, "items": serialize(db, rows)}


@router.get("/search")
def search(
    db: DB,
    tz: Zone,
    settings: Annotated[Settings, Depends(get_settings)],
    filters: Annotated[Filters, Depends()],
    q: Annotated[str | None, Query(max_length=300)] = None,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    month_day: Annotated[str | None, Query(alias="monthDay", pattern=r"^\d{2}-\d{2}$")] = None,
    year: Annotated[list[Annotated[int, Field(ge=1000, le=2999)]] | None, Query(max_length=4)] = None,
    date_field: Annotated[DateField, Query(alias="dateField")] = "any",
    sort: Literal["relevance", "newest", "oldest", "significance"] = "relevance",
    limit: Annotated[int, Query(ge=1, le=100)] = 24,
    offset: Annotated[int, Query(ge=0)] = 0,
    prefix: bool = False,
):
    """Historical search: the whole stored archive, one page at a time.

    `match` is "exact" when stories match everything asked; "closest" when none do and these are the
    nearest (the same month or year, or at least half of the words); else "none". Whenever there is
    no exact match, `discovery.needed` says the archive is missing it, and `corrections` may name
    misspelt words and what some story has instead ({"tsunmai": "tsunami"}), but only when the
    corrected search finds something.

    Words are matched whole, in any English form. `prefix` is for suggestions while typing: the last
    word may be unfinished.
    """
    words = search_index.terms(q)
    base = filters.conditions(db)
    dates = [in_dates(date_from, date_to, tz, date_field)] if date_from or date_to else []
    if month_day:
        published = func.to_char(func.timezone(tz.key, Article.published_at), "MM-DD") == month_day
        event = and_(Article.event_dated, Article.date_precision == "day", func.right(Article.date_value, 5) == month_day)
        dates.append({"published": published, "event": event}.get(date_field, or_(published, event)))
    for y in year or []:  # "World Cup 2014": in the text or the date
        dates.append(or_(search_index.has(str(y)), in_dates(date(y, 1, 1), date(y, 12, 31), tz, date_field)))

    order = ORDER.get(sort, ORDER["newest"])
    if sort == "relevance" and words:
        order = (search_index.relevance(q or "", words), *ORDER["newest"])
    wanted = search_index.has_all(words, prefix=prefix)
    total, rows = page_of(db, [*base, *dates, *wanted], order, limit, offset)
    if not total and len(words) >= 2:
        total, rows = page_of(db, [*base, *dates, search_index.has_joined(words)], order, limit, offset)
    match = "exact" if total else "none"

    corrections: dict[str, str] = {}
    if not total and words and not prefix:
        corrections = search_index.corrections(db, words)
        if corrections and not page_of(db, [*base, *dates, *search_index.has_all([corrections.get(w, w) for w in words])], order, 1, 0)[0]:
            corrections = {}

    if not total and date_from and date_from == date_to:
        y, m = date_from.year, date_from.month
        for start, end in ((date(y, m, 1), date(y, m, monthrange(y, m)[1])), (date(y, 1, 1), date(y, 12, 31))):
            total, rows = page_of(db, [*base, in_dates(start, end, tz, date_field), *wanted], order, limit, offset)
            if total:
                match = "closest"
                break
    loose = [w for w in [*words, *map(str, year or [])] if len(w) >= 3]
    if not total and len(loose) >= 2:
        score = sum((case((search_index.has(w), 1), else_=0) for w in loose), literal(0))
        near = [*base, or_(*map(search_index.has, loose)), score >= (len(loose) + 1) // 2]
        total, rows = page_of(db, near, (score.desc(), *ORDER["newest"]), limit, offset)
        match = "closest" if total else "none"

    asked = filters.asked() | {
        k: v
        for k, v in {
            "q": " ".join((q or "").split()), "from": date_from and date_from.isoformat(), "to": date_to and date_to.isoformat(),
            "dateField": date_field if date_field != "any" and (dates or month_day) else None, "monthDay": month_day, "years": year,
        }.items()
        if v
    }
    return {
        "total": total, "limit": limit, "offset": offset, "match": match, "items": serialize(db, rows), "corrections": corrections,
        "discovery": discovery.describe(db, settings, asked, needed=match != "exact"),
    }


@router.get("/facets")
def facets(db: DB):
    """How many stored stories each country, region, place, organisation, category and year has."""
    stories = func.count(func.distinct(ArticleCountry.article_id))
    regions: dict[str, int] = {}
    for col in (Country.region_id, Country.subregion_id):
        rows = db.execute(select(col, stories).join(ArticleCountry, ArticleCountry.country_code == Country.code).where(col.is_not(None)).group_by(col))
        regions |= dict(rows.all())
    # Every place paired with itself and the places it is in, so a state counts its cities' stories once.
    up = select(Place.id.label("id"), Place.id.label("above")).cte("up", recursive=True)
    up = up.union(select(up.c.id, Place.parent_id).join(Place, Place.id == up.c.above).where(Place.parent_id.is_not(None)))
    tree = select(Category.slug.label("slug"), Category.slug.label("above")).cte("tree", recursive=True)
    tree = tree.union(select(tree.c.slug, Category.parent_slug).join(Category, Category.slug == tree.c.above).where(Category.parent_slug.is_not(None)))
    places = select(up.c.above, func.count(func.distinct(ArticlePlace.article_id))).join(ArticlePlace, ArticlePlace.place_id == up.c.id).group_by(up.c.above)
    categories = (
        select(tree.c.above, func.count(func.distinct(ArticleCategory.article_id)))
        .select_from(ArticleCategory)
        .join(CategoryAlias, CategoryAlias.alias == ArticleCategory.category_slug, isouter=True)
        .join(tree, tree.c.slug == func.coalesce(CategoryAlias.category_slug, ArticleCategory.category_slug))
        .group_by(tree.c.above)
    )
    organisations = select(ArticleOrganisation.organisation_id, func.count()).group_by(ArticleOrganisation.organisation_id)
    year = extract("year", Article.date_start)
    return {
        "total": db.scalar(select(func.count()).select_from(Article)),
        "country": dict(db.execute(select(ArticleCountry.country_code, stories).group_by(ArticleCountry.country_code)).all()),
        "region": regions,
        "place": dict(db.execute(places).all()),
        "organisation": dict(db.execute(organisations).all()),
        "category": dict(db.execute(categories).all()),
        "years": [{"year": int(y), "count": n} for y, n in db.execute(select(year, func.count()).group_by(year).order_by(year.desc()))],
    }


@router.get("/calendar")
def calendar(db: DB, year: Annotated[int, Query(ge=1, le=9999)], month: Annotated[int | None, Query(ge=1, le=12)] = None):
    """The months of a year, or the days of a month, that have stories known that precisely."""
    part = extract("day" if month else "month", Article.date_start)
    conds = [extract("year", Article.date_start) == year]
    conds += [extract("month", Article.date_start) == month, Article.date_precision == "day"] if month else [Article.date_precision != "year"]
    return {"items": [{"value": int(v), "count": n} for v, n in db.execute(select(part, func.count()).where(*conds).group_by(part).order_by(part))]}


@router.get("/articles")
def list_articles(
    db: DB,
    filters: Annotated[Filters, Depends()],
    ids: Annotated[str | None, Query(max_length=12000)] = None,
    q: Annotated[str | None, Query(max_length=300)] = None,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    sort: Literal["newest", "oldest", "significance"] = "newest",
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Plain filtered list. `ids` (comma separated, at most 100) fetches particular stories."""
    conds = filters.conditions(db) + search_index.has_all(search_index.terms(q))
    if ids is not None:
        conds.append(Article.slug.in_([i for i in ids.split(",") if i][:100]))
    if date_from or date_to:
        conds.append(in_dates(date_from, date_to, ZoneInfo("UTC"), "any"))
    total, rows = page_of(db, conds, ORDER[sort], limit, offset)
    return {"total": total, "items": serialize(db, rows)}


@router.get("/articles/{slug}/related")
def related(slug: str, db: DB, limit: Annotated[int, Query(ge=1, le=12)] = 4):
    """Stories of the same event, or sharing topics (then category and country)."""
    a = db.scalar(select(Article).where(Article.slug == slug))
    if a is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such story.")
    topics = [search_index.has_phrase(t) for t in (a.topics or [])[:10] if search_index.normalise(t)]
    same_event = Article.event_id == a.event_id if a.event_id else false()
    codes = list(db.scalars(select(ArticleCountry.country_code).where(ArticleCountry.article_id == a.id)))
    same_country = exists().where(ArticleCountry.article_id == Article.id, ArticleCountry.country_code.in_(codes))
    score = sum((case((t, 2), else_=0) for t in topics), case((same_event, 5), else_=0))
    score = score + case((Article.category_slug == a.category_slug, 1), else_=0) + case((same_country, 1), else_=0)
    rows = db.scalars(select(Article).where(Article.id != a.id, or_(same_event, *topics)).order_by(score.desc(), *ORDER["newest"]).limit(limit))
    return {"items": serialize(db, list(rows))}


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
