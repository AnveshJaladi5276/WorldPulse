"""What the historical search looks through: one folded text per article, plus its sort time.

`articles.search_text` holds the headline, summary, topics, author and the names of its categories,
countries, places (with the places they are in), organisations, event and publishers: lower case,
without accents or punctuation. A trigram index makes "contains this word" fast however large the
archive grows. `articles.sort_at` is when the article was published, or when the event ended for
the curated records (which have no publication time of their own).
"""

import re
from datetime import UTC, datetime, time

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import geo as geo_mod
from .news_models import (
    Article, ArticleCategory, ArticleCountry, ArticleLink, ArticleOrganisation, ArticlePlace, Category, Country, Event, Organisation, Place, Source,
)

FILLER = frozenset("a an and the of in on at to for from by with about news latest is was were are what when where".split())
MAX_TERMS = 12


def normalise(text: str) -> str:
    """Lower case, no accents, every run of punctuation or spaces as one space."""
    return re.sub(r"[\W_]+", " ", geo_mod.fold(text)).strip()


def terms(text: str | None) -> list[str]:
    """The words of a search, without filler ("news about …") unless that is all there is."""
    words = list(dict.fromkeys(normalise(text or "").split()))
    return ([w for w in words if w not in FILLER] or words)[:MAX_TERMS]


def index_articles(db: Session, ids: list[int]) -> None:
    """(Re)builds search_text and sort_at for these articles."""
    if not ids:
        return
    parts: dict[int, list[str]] = {i: [] for i in ids}

    def collect(link, target, on, *columns) -> None:
        for aid, *names in db.execute(select(link.article_id, *columns).join(target, on).where(link.article_id.in_(ids))):
            for n in names:
                parts[aid].extend(n if isinstance(n, list) else [n] if n else [])

    collect(ArticleCategory, Category, Category.slug == ArticleCategory.category_slug, Category.name)
    collect(ArticleCountry, Country, Country.code == ArticleCountry.country_code, Country.name, Country.aliases)
    collect(
        ArticleOrganisation, Organisation, Organisation.id == ArticleOrganisation.organisation_id,
        Organisation.name, Organisation.acronym, Organisation.aliases,
    )
    collect(ArticleLink, Source, Source.id == ArticleLink.source_id, Source.name)
    # Places bring the places they are in: a story in Mumbai is found under Maharashtra.
    level = {(a, p) for a, p in db.execute(select(ArticlePlace.article_id, ArticlePlace.place_id).where(ArticlePlace.article_id.in_(ids)))}
    for _ in range(8):
        if not level:
            break
        places = {p.id: p for p in db.scalars(select(Place).where(Place.id.in_({pid for _, pid in level})))}
        for aid, pid in level:
            parts[aid].extend([places[pid].name, *(places[pid].aliases or [])])
        level = {(aid, places[pid].parent_id) for aid, pid in level if places[pid].parent_id}
    events = dict(db.execute(select(Event.id, Event.title)).all())
    for a in db.scalars(select(Article).where(Article.id.in_(ids))):
        own = [a.headline, a.summary, *(a.topics or []), a.author or "", events.get(a.event_id, "")]
        a.search_text = normalise(" ".join([*own, *parts[a.id]]))
        a.sort_at = a.published_at or datetime.combine(a.date_end, time(), UTC)
    db.flush()


def index_missing(db: Session) -> int:
    """Indexes articles stored before the index existed. Safe to run at every start."""
    total = 0
    while ids := list(db.scalars(select(Article.id).where(Article.search_text.is_(None)).order_by(Article.id).limit(500))):
        index_articles(db, ids)
        db.commit()
        total += len(ids)
    return total
