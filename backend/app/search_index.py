"""What the historical search looks through, and how words are matched.

`articles.search_text` holds the headline, summary, topics, author and the names of its categories,
countries, places (with the places they are in), organisations, event and publishers: lower case,
without accents or punctuation.

`articles.search_vector` holds the same words for PostgreSQL's full-text search, each marked with
where it comes from: A headline; B topics, event, countries, places and organisations; C summary,
author and categories; D publishers. Every word is stored as written and by its English stem, so
"elections" finds "election", while "putin" does not find "computing": words are matched whole, and
only `prefix` (suggestions while typing) matches the start of the last one.

`search_words` lists the words the stories use, to suggest a correction for a misspelt one.

`articles.sort_at` is when the article was published, or when the event ended for the curated
records (which have no publication time of their own).
"""

import re
from datetime import UTC, datetime, time

from sqlalchemy import and_, case, func, literal, or_, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import geo as geo_mod
from .news_models import (
    Article, ArticleCategory, ArticleCountry, ArticleLink, ArticleOrganisation, ArticlePlace, Category, Country, Event, Organisation, Place, SearchWord,
    Source,
)

FILLER = frozenset("a an and the of in on at to for from by with about news latest is was were are what when where".split())
MAX_TERMS = 12
MIN_TYPO = 5  # a shorter word is one letter away from too many others
# Languages written without spaces: there a word can't be told from its neighbours.
UNSPACED = re.compile(r"[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]")


def normalise(value: str) -> str:
    """Lower case, no accents, every run of punctuation or spaces as one space."""
    return re.sub(r"[\W_]+", " ", geo_mod.fold(value)).strip()


def terms(value: str | None) -> list[str]:
    """The words of a search, without filler ("news about …") unless that is all there is."""
    words = list(dict.fromkeys(normalise(value or "").split()))
    return ([w for w in words if w not in FILLER] or words)[:MAX_TERMS]


# ---- indexing ----------------------------------------------------------------------------------


# All the words as written, then all their stems, so that phrases stay together.
_VECTORS = text(
    "UPDATE articles SET search_vector = "
    + " || ".join(f"setweight(to_tsvector('{config}', t.{part}), '{part}')" for config in ("simple", "english") for part in "ABCD")
    + " FROM unnest(CAST(:ids AS integer[]), CAST(:a AS text[]), CAST(:b AS text[]), CAST(:c AS text[]), CAST(:d AS text[])) AS t(id, a, b, c, d)"
    " WHERE articles.id = t.id"
)


def index_articles(db: Session, ids: list[int]) -> None:
    """(Re)builds search_text, search_vector and sort_at for these articles, and notes their words."""
    if not ids:
        return
    about: dict[int, list[str]] = {i: [] for i in ids}  # names of what it is about
    filed: dict[int, list[str]] = {i: [] for i in ids}  # its categories
    publishers: dict[int, list[str]] = {i: [] for i in ids}

    def collect(link, target, on, *columns, into=about) -> None:
        for aid, *names in db.execute(select(link.article_id, *columns).join(target, on).where(link.article_id.in_(ids))):
            for n in names:
                into[aid].extend(n if isinstance(n, list) else [n] if n else [])

    for aid, name, parent in db.execute(
        select(ArticleCategory.article_id, Category.name, Category.parent_slug)
        .join(Category, Category.slug == ArticleCategory.category_slug)
        .where(ArticleCategory.article_id.in_(ids))
    ):
        # A broad category's name lists several subjects ("Technology, AI & Innovation") and a story
        # in it is about one of them, so only its main word counts; else "AI" would find them all.
        filed[aid].append(name if parent else re.split(r",| & ", name)[0])
    collect(ArticleCountry, Country, Country.code == ArticleCountry.country_code, Country.name, Country.aliases)
    collect(
        ArticleOrganisation, Organisation, Organisation.id == ArticleOrganisation.organisation_id,
        Organisation.name, Organisation.acronym, Organisation.aliases,
    )
    collect(ArticleLink, Source, Source.id == ArticleLink.source_id, Source.name, into=publishers)
    # Places bring the places they are in: a story in Mumbai is found under Maharashtra.
    level = {(a, p) for a, p in db.execute(select(ArticlePlace.article_id, ArticlePlace.place_id).where(ArticlePlace.article_id.in_(ids)))}
    for _ in range(8):
        if not level:
            break
        places = {p.id: p for p in db.scalars(select(Place).where(Place.id.in_({pid for _, pid in level})))}
        for aid, pid in level:
            about[aid].extend([places[pid].name, *(places[pid].aliases or [])])
        level = {(aid, places[pid].parent_id) for aid, pid in level if places[pid].parent_id}
    events = dict(db.execute(select(Event.id, Event.title)).all())
    words: set[str] = set()
    rows: list[tuple] = []
    for a in db.scalars(select(Article).where(Article.id.in_(ids))):
        parts = {
            "A": [a.headline],
            "B": [*(a.topics or []), events.get(a.event_id, ""), *about[a.id]],
            "C": [a.summary, a.author or "", *filed[a.id]],
            "D": publishers[a.id],
        }
        texts = {w: normalise(" ".join(p)) for w, p in parts.items()}
        a.search_text = " ".join(t for t in texts.values() if t)
        a.sort_at = a.published_at or datetime.combine(a.date_end, time(), UTC)
        words.update(w for k in "ABC" for w in texts[k].split() if MIN_TYPO <= len(w) <= 40 and w.isalpha())
        rows.append((a.id, *texts.values()))
    db.flush()
    if rows:
        db.execute(_VECTORS, dict(zip(("ids", "a", "b", "c", "d"), map(list, zip(*rows)), strict=True)))
    known = sorted(words)  # always in the same order, so two batches at once can't block each other
    for i in range(0, len(known), 5000):
        db.execute(insert(SearchWord).on_conflict_do_nothing(), [{"word": w} for w in known[i : i + 5000]])


def index_missing(db: Session) -> int:
    """Indexes articles stored before the index existed. Safe to run at every start."""
    total = 0
    missing = or_(Article.search_text.is_(None), Article.search_vector.is_(None))
    while ids := list(db.scalars(select(Article.id).where(missing).order_by(Article.id).limit(500))):
        index_articles(db, ids)
        db.commit()
        total += len(ids)
    return total


# ---- matching ----------------------------------------------------------------------------------


def _matches(query):
    return Article.search_vector.op("@@")(query)


def has(word: str, weights: str = "", prefix: bool = False):
    """The article has this word, in any English form, in the parts named by `weights` (any part without)."""
    if UNSPACED.search(word):
        return Article.search_text.contains(word, autoescape=True)
    quoted = f"'{word}'"  # normalised, so it is only letters and digits
    if prefix:
        return _matches(func.to_tsquery("simple", f"{quoted}:*{weights}"))
    q = f"{quoted}:{weights}" if weights else quoted
    # The English dictionary ignores words like "who"; as written they still count.
    return _matches(func.to_tsquery("simple", q).op("||")(func.to_tsquery("english", q)))


def has_all(words: list[str], weights: str = "", prefix: bool = False) -> list:
    return [has(w, weights, prefix and i == len(words) - 1) for i, w in enumerate(words)]


def has_joined(words: list[str]):
    """Two neighbouring words written as one: "corona virus" for "coronavirus"."""
    return or_(*(and_(*has_all([*words[:i], words[i] + words[i + 1], *words[i + 2 :]])) for i in range(len(words) - 1)))


def has_phrase(phrase_text: str):
    """These words, next to each other."""
    words = normalise(phrase_text).split()
    if len(words) == 1 or any(map(UNSPACED.search, words)):
        return and_(*has_all(words))
    phrase = " ".join(words)
    return _matches(func.phraseto_tsquery("simple", phrase).op("||")(func.phraseto_tsquery("english", phrase)))


def relevance(typed: str, words: list[str]):
    """0: the headline has the search exactly as typed; 1: it has all the words; 2: it does together
    with the topics, places and names; 3: they are elsewhere (summary, categories, publishers)."""
    phrase = " <-> ".join(f"'{w}':A" for w in normalise(typed).split()[:MAX_TERMS])
    return case(
        (_matches(func.to_tsquery("simple", phrase)), 0),
        (and_(*has_all(words, "A")), 1),
        (and_(*has_all(words, "AB")), 2),
        else_=3,
    )


# ---- typing mistakes ---------------------------------------------------------------------------


def distance(a: str, b: str) -> int:
    """How many letters are added, missing, changed or swapped with their neighbour."""
    before: list[int] = []
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, before, row = before, row, [i]
        for j, y in enumerate(b, 1):
            best = min(before[j] + 1, row[j - 1] + 1, before[j - 1] + (x != y))
            if i > 1 and j > 1 and x == b[j - 2] and a[i - 2] == y:
                best = min(best, last[j - 2] + 1)
            row.append(best)
    return row[-1]


def corrections(db: Session, words: list[str]) -> dict[str, str]:
    """For words that no story has, the closest one that some story has: {"tsunmai": "tsunami"}."""
    out: dict[str, str] = {}
    for w in words:
        if len(w) < MIN_TYPO or not w.isalpha() or UNSPACED.search(w) or db.scalar(select(literal(1)).select_from(Article).where(has(w)).limit(1)):
            continue
        db.execute(select(func.set_config("pg_trgm.similarity_threshold", "0.2", True)))  # for this transaction
        near = db.scalars(
            select(SearchWord.word).where(SearchWord.word.op("%%")(w)).order_by(func.similarity(SearchWord.word, w).desc(), SearchWord.word).limit(100)
        )
        best = min(((distance(w, n), i, n) for i, n in enumerate(near)), default=None)
        if best and best[0] <= (1 if len(w) < 8 else 2):
            out[w] = best[2]
    return out
