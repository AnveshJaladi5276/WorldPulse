"""Loads the curated taxonomy, historical stories and events (app/seed/curated.json).

Idempotent: re-running updates curated rows in place and never touches ingested articles or any
user data. The JSON is generated from the frontend data (npm run seed:export).
"""

import json
import logging
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import fuzzy_dates
from .news_models import Article, ArticleCountry, ArticleLink, Category, Country, Event, Region, Source

SEED_FILE = Path(__file__).resolve().parent / "seed" / "curated.json"
log = logging.getLogger("world_pulse.seed")


def load_seed() -> dict:
    return json.loads(SEED_FILE.read_text(encoding="utf-8"))


def source_for(db: Session, name: str, kind: str, homepage: str | None = None) -> Source:
    src = db.scalar(select(Source).where(Source.name == name))
    if src is None:
        src = Source(name=name, kind=kind, homepage=homepage)
        db.add(src)
        db.flush()
    return src


def seed_curated(db: Session, data: dict | None = None) -> dict[str, int]:
    data = data or load_seed()
    for r in data["regions"]:
        db.merge(Region(id=r["id"], name=r["name"], blurb=r.get("blurb", "")))
    db.flush()
    for c in data["countries"]:
        db.merge(Country(code=c["code"], name=c["name"], region_id=c["region"]))
    for i, c in enumerate(data["categories"]):
        db.merge(Category(slug=c["slug"], name=c["name"], short=c["short"], description=c["description"], related=c["related"], position=i))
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
        db.execute(delete(ArticleCountry).where(ArticleCountry.article_id == art.id))
        db.execute(delete(ArticleLink).where(ArticleLink.article_id == art.id))
        for i, code in enumerate(s["countries"]):
            db.add(ArticleCountry(article_id=art.id, country_code=code, position=i))
        for i, link in enumerate(s["sources"]):
            src = source_for(db, link["publisher"], link["kind"])
            db.add(ArticleLink(article_id=art.id, source_id=src.id, url=link["url"], kind=link["kind"], position=i))
    db.commit()
    log.info("curated seed: %d created, %d updated", created, updated)
    return {"created": created, "updated": updated}
