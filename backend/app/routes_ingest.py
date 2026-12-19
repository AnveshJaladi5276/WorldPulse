"""Ingestion API for automation (n8n). n8n never writes to the database; it submits here.

POST /ingest/articles   Authorization: Bearer <WP_INGEST_TOKEN>
    { "workflow": "WP-02 RSS Collector", "runId": "<n8n execution id>", "articles": [ {...}, ... ] }
    → 200 { run, results: [ { index, status: created | duplicate | rejected, id?, reason? } ] }
GET  /ingest/runs       recent runs (same token)

Each article is validated on its own, so one bad record never sinks the batch. Re-sending the same
link is safe: it is matched by its normalised URL and reported as a duplicate (idempotent).
Only a title, a short snippet and metadata are stored — never full article text.

Geography (all optional; nothing is ever inferred from the text):
- countries: ISO alpha-2 or alpha-3 codes, or names/aliases from GET /news/taxonomy;
- places: an existing place id, or {name, kind, country, parent?, isoCode?, lat?, lon?, aliases?} to
  register a new one (matched first by country, kind and name or alias, so re-sending is safe). A
  place's country must be one of the article's countries. Coordinates are stored only when given;
- organisations: an existing id, acronym or name, or {name, acronym?, kind?, aliases?} to register one.
New places and organisations are stored with origin "ingested" and listed in the item's result.

Dates: publishedAt is when the publisher published the article, and alone decides whether it is
latest news. eventDate (optional: "YYYY", "YYYY-MM" or "YYYY-MM-DD") is when the event happened, for
example for an anniversary report; send it only when the article states it.

Historical discovery (optional): `discoveryId` on the batch names the search it answers (see
routes_discovery.py). New articles are marked as found for it.

Sources (all optional):
- source.type: the publisher's type (news-agency, newspaper, broadcaster, public-body, …), kept
  only for a publisher that has none yet;
- sourceType: what the article's own link is (news-report, press-release, …);
- links: up to 10 more sources, e.g. the official document a report is based on:
  {url, publisher: {name, homepage?, type?}, role?: primary | secondary | background (default
  secondary), sourceType?, headline?, author?, published?: "YYYY" | "YYYY-MM" | "YYYY-MM-DD"}.
The article's own link is its primary source, with the feed's title, author and day. A Wikipedia
link is always stored as background reading, never as an original source. Every link is stored as
unverified: a submission cannot mark anything verified (such fields are ignored).
"""

import hashlib
import hmac
import html
import re
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import AwareDatetime, BaseModel, Discriminator, Field, Tag, ValidationError, field_validator, model_validator
from sqlalchemy import select

from .config import Settings, get_settings
from .deps import DB
from . import fuzzy_dates
from . import geo as geo_mod
from . import sources as src_mod
from . import taxonomy as tax_mod
from .news_models import (
    Article, ArticleCategory, ArticleCountry, ArticleLink, ArticleOrganisation, ArticlePlace, DiscoveryRequest, Event, IngestionRun, Organisation, Place,
)
from .news_seed import source_for
from .search_index import index_articles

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


PublisherType = Literal[src_mod.PUBLISHER_TYPES]
SourceType = Literal[src_mod.SOURCE_TYPES]


class SourceIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    homepage: str | None = Field(default=None, max_length=500)
    type: PublisherType | None = None


class LinkIn(BaseModel):
    """Another source of the same article (e.g. the official document behind a report)."""

    url: str = Field(max_length=2000)
    publisher: SourceIn
    role: Literal["primary", "secondary", "background"] = "secondary"
    sourceType: SourceType | None = None
    headline: str | None = Field(default=None, max_length=1000)
    author: str | None = Field(default=None, max_length=200)
    published: str | None = Field(default=None, max_length=10)

    @field_validator("published")
    @classmethod
    def _fuzzy(cls, v: str | None) -> str | None:
        if v is not None:
            fuzzy_dates.validate(v, {4: "year", 7: "month"}.get(len(v), "day"))
        return v


def precision_of(v: str) -> str:
    return {4: "year", 7: "month"}.get(len(v), "day")


Name = Annotated[str, Field(min_length=1, max_length=160)]


class PlaceIn(BaseModel):
    """A place to register (or match) for an article."""

    name: Name
    kind: Literal["state", "city", "site", "landmark", "area"] = "city"
    country: str = Field(min_length=2, max_length=120)
    parent: str | None = Field(default=None, max_length=80)
    isoCode: str | None = Field(default=None, max_length=10)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    aliases: list[Name] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def _both_coordinates(self):
        if (self.lat is None) != (self.lon is None):
            raise ValueError("give both lat and lon, or neither")
        return self


class OrganisationIn(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    acronym: str | None = Field(default=None, max_length=40)
    kind: str = Field(default="other", max_length=24)
    aliases: list[Name] = Field(default_factory=list, max_length=10)


def _ref_or_new(v: object) -> str:
    return "ref" if isinstance(v, str) else "new"


# Either a reference (id, code or name) or an object describing a new entry; errors name the form that was sent.
PlaceRef = Annotated[Annotated[Annotated[str, Field(max_length=80)], Tag("ref")] | Annotated[PlaceIn, Tag("new")], Discriminator(_ref_or_new)]
OrganisationRef = Annotated[
    Annotated[Annotated[str, Field(max_length=200)], Tag("ref")] | Annotated[OrganisationIn, Tag("new")], Discriminator(_ref_or_new)
]


class ArticleIn(BaseModel):
    url: str = Field(max_length=2000)
    title: str = Field(min_length=1, max_length=1000)
    summary: str = Field(default="", max_length=20000)
    publishedAt: AwareDatetime
    eventDate: str | None = Field(default=None, max_length=10)
    source: SourceIn
    category: str = Field(max_length=64)
    # Optional: more categories or subcategories (secondary). Old slugs are accepted (aliases).
    categories: list[Annotated[str, Field(max_length=64)]] = Field(default_factory=list, max_length=10)
    # ISO alpha-2 or alpha-3 codes, or country names / aliases.
    countries: list[Annotated[str, Field(max_length=120)]] = Field(default_factory=list, max_length=10)
    places: list[PlaceRef] = Field(default_factory=list, max_length=20)
    organisations: list[OrganisationRef] = Field(default_factory=list, max_length=20)
    topics: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=10)
    author: str | None = Field(default=None, max_length=200)
    language: str | None = Field(default=None, max_length=12)
    sourceType: SourceType | None = None
    links: list[LinkIn] = Field(default_factory=list, max_length=10)
    significance: int = Field(default=2, ge=1, le=5)
    impact: int = Field(default=2, ge=1, le=5)
    eventId: str | None = Field(default=None, max_length=80)

    @field_validator("eventDate")
    @classmethod
    def _event_date(cls, v: str | None) -> str | None:
        if v is not None:
            fuzzy_dates.validate(v, precision_of(v))
        return v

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
    discoveryId: int | None = None
    articles: list[dict] = Field(max_length=MAX_BATCH)


def _reason(err: ValidationError) -> str:
    first = err.errors()[0]
    where = ".".join(str(p) for p in first["loc"]) or "article"
    return f"{where}: {first['msg']}"[:300]


class GeoRegistry:
    """Resolves places and organisations for a batch, registering new ones once (also within the batch)."""

    def __init__(self, db: DB):
        self.db = db
        self.geo = geo_mod.load(db)
        self.place_key: dict[tuple[str, str, str], str] = {}
        for p in db.scalars(select(Place)):
            for n in [p.name, *(p.aliases or [])]:
                self.place_key.setdefault((p.country_code, p.kind, geo_mod.fold(n)), p.id)

    def place_plan(self, ref: "str | PlaceIn", countries: list[str]) -> str | PlaceIn:
        """Validate a place reference: an existing id, or a spec to match or register later."""
        if isinstance(ref, str):
            country = self.geo.place_country.get(ref)
            if country is None:
                raise ValueError(f"unknown place {ref!r}")
            if country not in countries:
                raise ValueError(f"place {ref!r} is in {country}, which is not one of the article's countries")
            return ref
        code = self.geo.country(ref.country)
        if code is None:
            raise ValueError(f"unknown country {ref.country!r} for place {ref.name!r}")
        if code not in countries:
            raise ValueError(f"place {ref.name!r} is in {code}, which is not one of the article's countries")
        if ref.parent is not None and self.geo.place_country.get(ref.parent) != code:
            raise ValueError(f"parent {ref.parent!r} of place {ref.name!r} is not a known place in {code}")
        return ref.model_copy(update={"country": code})

    def place_id(self, plan: str | PlaceIn, created: list[str]) -> str:
        if isinstance(plan, str):
            return plan
        name = clean_text(plan.name)
        for n in [name, *plan.aliases]:
            found = self.place_key.get((plan.country, plan.kind, geo_mod.fold(n)))
            if found:
                return found
        base = f"{plan.country.lower()}-{geo_mod.kebab(name)}"[:72] or plan.country.lower()
        pid, n = base, 2
        while self.db.get(Place, pid) is not None:
            pid, n = f"{base}-{n}", n + 1
        self.db.add(
            Place(
                id=pid, name=name, kind=plan.kind, country_code=plan.country, parent_id=plan.parent, iso_code=plan.isoCode,
                lat=plan.lat, lon=plan.lon, aliases=[clean_text(a) for a in plan.aliases], origin="ingested",
            )
        )
        self.db.flush()
        for n in [name, *plan.aliases]:
            self.place_key[(plan.country, plan.kind, geo_mod.fold(n))] = pid
        self.geo.place_country[pid] = plan.country
        self.geo.place_parent[pid] = plan.parent
        created.append(pid)
        return pid

    def organisation_plan(self, ref: "str | OrganisationIn") -> str | OrganisationIn:
        if isinstance(ref, str):
            oid = self.geo.organisation(ref)
            if oid is None:
                raise ValueError(f"unknown organisation {ref!r} (send {{name, acronym?}} to register it)")
            return oid
        return ref

    def organisation_id(self, plan: str | OrganisationIn, created: list[str]) -> str:
        if isinstance(plan, str):
            return plan
        for k in [plan.name, plan.acronym, *plan.aliases]:
            if k and (found := self.geo.organisation(k)):
                return found
        base = geo_mod.kebab(plan.acronym or plan.name)[:56] or "organisation"
        oid, n = base, 2
        while self.db.get(Organisation, oid) is not None:
            oid, n = f"{base}-{n}", n + 1
        self.db.add(
            Organisation(
                id=oid, name=clean_text(plan.name), acronym=clean_text(plan.acronym) if plan.acronym else None, kind=plan.kind,
                aliases=[clean_text(a) for a in plan.aliases], origin="ingested",
            )
        )
        self.db.flush()
        for k in [oid, plan.name, plan.acronym, *plan.aliases]:
            if k:
                self.geo.org_key[geo_mod.fold(k)] = oid
        created.append(oid)
        return oid


@router.post("/articles")
def ingest_articles(body: BatchIn, db: DB, _: Automation):
    tax = tax_mod.load(db)
    reg = GeoRegistry(db)
    if body.discoveryId is not None and db.get(DiscoveryRequest, body.discoveryId) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Unknown discoveryId.")
    # Pages that are already an original source of a curated record: the same story, not a new one.
    curated: dict[str, str] = {}
    for link, record in db.execute(
        select(ArticleLink.url, Article.slug).join(Article, Article.id == ArticleLink.article_id)
        .where(Article.origin == "curated", ArticleLink.role != "background")
    ):
        curated.setdefault(canonical_url(link), record)
    new_ids: list[int] = []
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
            primary = tax.resolve(item.category)
            if primary is None:
                raise ValueError(f"unknown category {item.category!r}")
            extra = []
            for c in item.categories:
                r = tax.resolve(c)
                if r is None:
                    raise ValueError(f"unknown category {c!r}")
                extra.append(r)
            # A subcategory given as the main category files the story under its top level too.
            roles = [(tax.root(primary), "primary")] + ([(primary, "sub")] if tax.root(primary) != primary else [])
            roles += [(c, "sub" if tax.parent.get(c) else "secondary") for c in extra]
            codes = []
            for c in item.countries:
                code = reg.geo.country(c)
                if code is None:
                    raise ValueError(f"unknown country {c!r}")
                codes.append(code)
            codes = list(dict.fromkeys(codes))
            place_plans = [reg.place_plan(p, codes) for p in item.places]
            org_plans = [reg.organisation_plan(o) for o in item.organisations]
            if item.eventId and db.get(Event, item.eventId) is None:
                raise ValueError(f"unknown event {item.eventId!r}")
            link_plans = []
            for n, extra_link in enumerate(item.links):
                try:
                    link_url = canonical_url(extra_link.url)
                except ValueError as e:
                    raise ValueError(f"links[{n}]: {e}") from None
                if not clean_text(extra_link.publisher.name):
                    raise ValueError(f"links[{n}]: publisher name is empty")
                link_plans.append((link_url, extra_link))
        except ValidationError as e:
            results.append({"index": index, "status": "rejected", "reason": _reason(e)})
            continue
        except ValueError as e:
            results.append({"index": index, "status": "rejected", "reason": str(e)[:300]})
            continue

        existing = seen.get(url) or curated.get(url) or db.scalar(select(Article.slug).where(Article.canonical_url == url))
        if existing:
            results.append({"index": index, "status": "duplicate", "id": existing})
            continue

        summary = clean_text(item.summary)
        if len(summary) > SUMMARY_MAX:
            summary = summary[:SUMMARY_MAX].rsplit(" ", 1)[0] + "…"
        day = item.publishedAt.astimezone(UTC).date()
        event, precision = (item.eventDate, precision_of(item.eventDate)) if item.eventDate else (day.isoformat(), "day")
        slug = "n-" + hashlib.sha256(url.encode()).hexdigest()[:16]
        art = Article(
            slug=slug, headline=title, summary=summary, category_slug=tax.root(primary),
            date_value=event, date_precision=precision, event_dated=item.eventDate is not None,
            date_start=fuzzy_dates.start_of(event, precision), date_end=fuzzy_dates.end_of(event, precision),
            discovery_id=body.discoveryId,
            topics=list(dict.fromkeys(clean_text(t) for t in item.topics if clean_text(t))),
            significance=item.significance, impact=item.impact, event_id=item.eventId, origin="ingested",
            canonical_url=url, published_at=item.publishedAt, author=clean_text(item.author) if item.author else None,
            language=item.language, ingestion_run_id=run.id,
        )
        db.add(art)
        db.flush()
        new_ids.append(art.id)
        done: set[str] = set()
        for i, (cat, role) in enumerate(roles):
            if cat not in done:
                done.add(cat)
                db.add(ArticleCategory(article_id=art.id, category_slug=cat, role=role, position=i))
        for i, code in enumerate(codes):
            db.add(ArticleCountry(article_id=art.id, country_code=code, position=i))
        registered: dict[str, list[str]] = {"places": [], "organisations": []}
        for i, pid in enumerate(dict.fromkeys(reg.place_id(p, registered["places"]) for p in place_plans)):
            db.add(ArticlePlace(article_id=art.id, place_id=pid, position=i))
        for i, oid in enumerate(dict.fromkeys(reg.organisation_id(o, registered["organisations"]) for o in org_plans)):
            db.add(ArticleOrganisation(article_id=art.id, organisation_id=oid, position=i))
        add_link(db, art.id, 0, url, item.source, "primary", item.sourceType, title, art.author, (day.isoformat(), "day"))
        stored = {url}
        for link_url, extra_link in link_plans:
            if link_url in stored:
                continue
            stored.add(link_url)
            published = (extra_link.published, {4: "year", 7: "month"}.get(len(extra_link.published), "day")) if extra_link.published else None
            headline = clean_text(extra_link.headline)[:300] if extra_link.headline else None
            author = clean_text(extra_link.author) if extra_link.author else None
            add_link(db, art.id, len(stored) - 1, link_url, extra_link.publisher, extra_link.role, extra_link.sourceType, headline, author, published)
        seen[url] = slug
        result = {"index": index, "status": "created", "id": slug}
        if registered["places"] or registered["organisations"]:
            result["registered"] = {k: v for k, v in registered.items() if v}
        results.append(result)

    db.flush()
    index_articles(db, new_ids)
    run.created = sum(r["status"] == "created" for r in results)
    run.duplicates = sum(r["status"] == "duplicate" for r in results)
    run.rejected = sum(r["status"] == "rejected" for r in results)
    run.problems = [{"index": r["index"], "reason": r["reason"]} for r in results if r["status"] == "rejected"]
    db.commit()
    return {"run": _run_json(run), "results": results}


def add_link(db, article_id: int, position: int, url: str, publisher: SourceIn, role: str, source_type: str | None,
             headline: str | None, author: str | None, published: tuple[str, str] | None) -> None:
    """Store one source link. Wikipedia becomes background; nothing is ever stored as verified."""
    wiki = src_mod.is_wikipedia(url)
    kind = "reference" if wiki else "publisher"
    src = source_for(db, clean_text(publisher.name), kind, publisher.homepage)
    if src.publisher_type is None and (publisher.type or wiki):
        src.publisher_type = "reference" if wiki else publisher.type
    db.add(ArticleLink(
        article_id=article_id, source_id=src.id, url=url, kind=kind, position=position,
        role=src_mod.role_for(url, kind, role), source_type="reference" if wiki else source_type,
        headline=headline or None, author=author or None,
        published_value=published[0] if published else None, published_precision=published[1] if published else None,
        verification="unverified",
    ))


def _run_json(r: IngestionRun) -> dict:
    return {
        "id": r.id, "workflow": r.workflow, "runId": r.external_run_id, "receivedAt": r.received_at.isoformat() if r.received_at else None,
        "received": r.received, "created": r.created, "duplicates": r.duplicates, "rejected": r.rejected, "problems": r.problems,
    }


@router.get("/runs")
def list_runs(db: DB, _: Automation, limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return {"items": [_run_json(r) for r in db.scalars(select(IngestionRun).order_by(IngestionRun.id.desc()).limit(limit))]}
