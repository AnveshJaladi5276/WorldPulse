"""Loads the curated taxonomy, historical stories and events (app/seed/curated.json).

Idempotent: re-running updates curated rows in place and never touches ingested articles or any
user data. The JSON is generated from the frontend data (npm run seed:export).

Categories: curated categories missing from the seed are retired (active=False), never deleted, so
older rows that still point at them stay valid; their aliases say what they mean now. Categories an
operator added (origin "custom") are never touched.

Geography: regions (continents, then UN M49 subregions), every ISO 3166-1 country and area, the
curated places (states before the cities inside them) and international organisations. Places and
organisations registered by ingestion (origin "ingested") are never overwritten.
"""

import json
import logging
from datetime import date
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import fuzzy_dates, sources
from .news_models import (
    Article, ArticleCategory, ArticleCountry, ArticleLink, ArticleOrganisation, ArticlePlace, Category, CategoryAlias, Country, Event,
    Organisation, Place, Region, Source,
)

from .search_index import index_articles

SEED_FILE = Path(__file__).resolve().parent / "seed" / "curated.json"
log = logging.getLogger("world_pulse.seed")


def load_seed() -> dict:
    return json.loads(SEED_FILE.read_text(encoding="utf-8"))


OFFICIAL_TYPES = {"public-body", "intergovernmental", "research", "sports-body"}


def source_for(db: Session, name: str, kind: str, homepage: str | None = None) -> Source:
    src = db.scalar(select(Source).where(Source.name == name))
    if src is None:
        src = Source(name=name, kind=kind, homepage=homepage)
        db.add(src)
        db.flush()
    return src


def seed_curated(db: Session, data: dict | None = None) -> dict[str, int]:
    data = data or load_seed()
    # Continents come before the subregions inside them.
    for i, r in sorted(enumerate(data["regions"]), key=lambda ir: (bool(ir[1].get("parent")), ir[0])):
        db.merge(Region(id=r["id"], name=r["name"], blurb=r.get("blurb", ""), kind=r.get("kind", "continent"), parent_id=r.get("parent"), position=i))
        db.flush()
    for c in data["countries"]:
        db.merge(
            Country(
                code=c["code"], name=c["name"], region_id=c["region"], subregion_id=c.get("subregion"), alpha3=c.get("alpha3"),
                m49=c.get("m49"), independent=c.get("independent"), kind=c.get("kind"), aliases=c.get("aliases", []),
            )
        )
    db.flush()
    for p in data.get("places", []):  # parents first (checked by the frontend tests)
        existing = db.get(Place, p["id"])
        if existing is not None and existing.origin != "curated":
            continue
        db.merge(
            Place(
                id=p["id"], name=p["name"], kind=p["kind"], label=p.get("label"), country_code=p["country"], parent_id=p.get("parent"),
                iso_code=p.get("isoCode"), lat=p.get("lat"), lon=p.get("lon"), aliases=p.get("aliases", []), origin="curated",
            )
        )
        db.flush()
    for o in data.get("organisations", []):
        existing = db.get(Organisation, o["id"])
        if existing is not None and existing.origin != "curated":
            continue
        db.merge(Organisation(id=o["id"], name=o["name"], acronym=o.get("acronym"), kind=o["kind"], aliases=o.get("aliases", []), origin="curated"))
    db.flush()
    # Parents before children (the seed lists top-level categories first; sort defensively anyway).
    seeded = {c["slug"] for c in data["categories"]}
    depth = {c["slug"]: 0 if not c.get("parent") else 1 for c in data["categories"]}
    for i, c in sorted(enumerate(data["categories"]), key=lambda ic: (depth[ic[1]["slug"]], ic[0])):
        db.merge(
            Category(
                slug=c["slug"], name=c["name"], short=c["short"], description=c["description"], related=c["related"],
                position=i, parent_slug=c.get("parent"), active=True, origin="curated",
            )
        )
        db.flush()
    for old in db.scalars(select(Category).where(Category.origin == "curated", Category.slug.not_in(seeded))):
        old.active = False
    for a in data.get("categoryAliases", []):
        if a["alias"] in seeded:
            raise ValueError(f"alias {a['alias']} is also a category")
        db.merge(CategoryAlias(alias=a["alias"], category_slug=a["to"]))
    db.flush()

    for pos, e in enumerate(data["events"]):
        db.merge(
            Event(
                position=pos,
                id=e["id"], title=e["title"], overview=e["overview"], category_slug=e["category"], countries=e["countries"],
                timeline=e["timeline"], key_points=e["keyPoints"], why_it_matters=e["whyItMatters"], related=e["related"], origin="curated",
            )
        )
    db.flush()

    # Publisher details for the curated sources (a publisher first seen through ingestion keeps its own).
    for p in data.get("publishers", []):
        kind = "reference" if p["type"] == "reference" else "official" if p["type"] in OFFICIAL_TYPES else "publisher"
        src = source_for(db, p["name"], kind)
        src.publisher_type, src.homepage, src.country_code = p["type"], p.get("homepage"), p.get("country")
    db.flush()

    created = updated = 0
    for s in data["stories"]:
        fuzzy_dates.validate(s["date"]["value"], s["date"]["precision"])
        end = s.get("endDate") or s["date"]
        art = db.scalar(select(Article).where(Article.slug == s["id"]))
        if art is None:
            art = Article(slug=s["id"], origin="curated")
            db.add(art)
            created += 1
        elif art.origin != "curated":
            raise ValueError(f"slug {s['id']} already used by an ingested article")
        else:
            updated += 1
        art.headline = s["headline"]
        art.summary = s["summary"]
        art.category_slug = s["category"]
        art.date_value, art.date_precision = s["date"]["value"], s["date"]["precision"]
        art.end_value = s["endDate"]["value"] if s.get("endDate") else None
        art.end_precision = s["endDate"]["precision"] if s.get("endDate") else None
        art.date_start = fuzzy_dates.start_of(s["date"]["value"], s["date"]["precision"])
        art.date_end = fuzzy_dates.end_of(end["value"], end["precision"])
        art.topics = s["topics"]
        art.image_id = s["image"]["id"] if s.get("image") else None
        art.image_illustrative = bool(s.get("image", {}).get("illustrative"))
        art.significance, art.impact = s["significance"], s["impact"]
        art.event_id = s.get("eventId")
        db.flush()
        db.execute(delete(ArticleCategory).where(ArticleCategory.article_id == art.id))
        roles = [(s["category"], "primary")] + [(c, "secondary") for c in s.get("secondary", [])] + [(c, "sub") for c in s.get("subcategories", [])]
        for i, (slug, role) in enumerate(dict.fromkeys(roles)):
            db.add(ArticleCategory(article_id=art.id, category_slug=slug, role=role, position=i))
        db.execute(delete(ArticleCountry).where(ArticleCountry.article_id == art.id))
        db.execute(delete(ArticlePlace).where(ArticlePlace.article_id == art.id))
        db.execute(delete(ArticleOrganisation).where(ArticleOrganisation.article_id == art.id))
        for i, pid in enumerate(dict.fromkeys(s.get("places", []))):
            db.add(ArticlePlace(article_id=art.id, place_id=pid, position=i))
        for i, oid in enumerate(dict.fromkeys(s.get("organisations", []))):
            db.add(ArticleOrganisation(article_id=art.id, organisation_id=oid, position=i))
        db.execute(delete(ArticleLink).where(ArticleLink.article_id == art.id))
        for i, code in enumerate(s["countries"]):
            db.add(ArticleCountry(article_id=art.id, country_code=code, position=i))
        for i, link in enumerate({l["url"]: l for l in s["sources"]}.values()):
            src = source_for(db, link["publisher"], link["kind"])
            published = link.get("published")
            if published:
                fuzzy_dates.validate(published["value"], published["precision"])
            checked = link.get("checked")
            verification = link.get("verification", "unverified")
            if verification == "verified" and not checked:
                raise ValueError(f"{s['id']}: a verified source needs the date and method of its check")
            db.add(ArticleLink(
                article_id=art.id, source_id=src.id, url=link["url"], kind=link["kind"], position=i,
                role=sources.role_for(link["url"], link["kind"], link.get("role")), source_type=link.get("sourceType"),
                headline=link.get("headline"), author=link.get("author"),
                published_value=published["value"] if published else None, published_precision=published["precision"] if published else None,
                verification=verification,
                checked_on=date.fromisoformat(checked["on"]) if checked else None, check_method=checked["method"] if checked else None,
            ))
    db.flush()
    index_articles(db, list(db.scalars(select(Article.id).where(Article.origin == "curated"))))
    db.commit()
    log.info("curated seed: %d created, %d updated", created, updated)
    return {"created": created, "updated": updated}
