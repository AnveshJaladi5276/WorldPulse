"""News and personal tables: taxonomy, sources, articles, events, ingestion ledger, My Pulse.

Articles and events are separate (brief §12.3). Dates keep their precision (brief §14.1): the
original value ("2010-07"), its precision, and the first/last day it could mean, for range queries.
"""

from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, true
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base
from .models import utcnow


class Region(Base):
    """A continent, or a UN M49 subregion inside one (kind "subregion", parent_id = the continent)."""

    __tablename__ = "regions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    blurb: Mapped[str] = mapped_column(String(200), default="")
    kind: Mapped[str] = mapped_column(String(16), default="continent", server_default="continent")
    parent_id: Mapped[str | None] = mapped_column(ForeignKey("regions.id"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class Country(Base):
    """An ISO 3166-1 country or area (plus "EU" and the historical "SU"). region_id is the continent."""

    __tablename__ = "countries"
    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    region_id: Mapped[str] = mapped_column(ForeignKey("regions.id"))
    subregion_id: Mapped[str | None] = mapped_column(ForeignKey("regions.id"), index=True)
    alpha3: Mapped[str | None] = mapped_column(String(3), unique=True)
    m49: Mapped[str | None] = mapped_column(String(3))
    # As given in ISO 3166-1; NULL for entries that are not ISO countries (EU, SU).
    independent: Mapped[bool | None] = mapped_column(Boolean)
    # NULL for ISO entries; "supranational" or "historical" otherwise.
    kind: Mapped[str | None] = mapped_column(String(16))
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")


class Place(Base):
    """A place below the country: state/province (kind "state"), city, site, landmark or area.

    parent_id links a city to its state. Coordinates are stored only when documented, never guessed.
    curated places come from the seed; ingested ones were registered by automation."""

    __tablename__ = "places"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(16))  # state | city | site | landmark | area
    label: Mapped[str | None] = mapped_column(String(40))  # "Province", "Union territory", …
    country_code: Mapped[str] = mapped_column(ForeignKey("countries.code"), index=True)
    parent_id: Mapped[str | None] = mapped_column(ForeignKey("places.id"), index=True)
    iso_code: Mapped[str | None] = mapped_column(String(10))  # ISO 3166-2, for subdivisions
    lat: Mapped[float | None] = mapped_column(Float)
    lon: Mapped[float | None] = mapped_column(Float)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    origin: Mapped[str] = mapped_column(String(16), default="curated")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Organisation(Base):
    """An international organisation (UN agencies, alliances, blocs, courts, scientific and sports bodies)."""

    __tablename__ = "organisations"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    acronym: Mapped[str | None] = mapped_column(String(40))
    kind: Mapped[str] = mapped_column(String(24), default="other")
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    origin: Mapped[str] = mapped_column(String(16), default="curated")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Category(Base):
    """A category or subcategory (any depth through `parent_slug`). Rows are data: adding one needs
    no code change. Retired rows are kept with active=False (and usually an alias), never deleted."""

    __tablename__ = "categories"
    slug: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    short: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(String(300), default="")
    related: Mapped[list[str]] = mapped_column(JSON, default=list)
    position: Mapped[int] = mapped_column(Integer, default=0)
    parent_slug: Mapped[str | None] = mapped_column(ForeignKey("categories.slug"), index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    # curated = from the seed (the seed may retire it); custom = added by an operator (the seed never touches it).
    origin: Mapped[str] = mapped_column(String(16), default="curated", server_default="curated")


class CategoryAlias(Base):
    """An old or alternative slug that keeps working (saved follows, links, older ingestion payloads)."""

    __tablename__ = "category_aliases"
    alias: Mapped[str] = mapped_column(String(64), primary_key=True)
    category_slug: Mapped[str] = mapped_column(ForeignKey("categories.slug"))


class Source(Base):
    """A publisher or reference site. Ingested sources are registered on first sight."""

    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160), unique=True)
    homepage: Mapped[str | None] = mapped_column(String(500))
    kind: Mapped[str] = mapped_column(String(16), default="publisher")  # reference | official | publisher
    # news-agency | newspaper | broadcaster | magazine | digital-news | public-body | intergovernmental |
    # research | journal | university | company | sports-body | reference | other (NULL: not recorded)
    publisher_type: Mapped[str | None] = mapped_column(String(24))
    country_code: Mapped[str | None] = mapped_column(ForeignKey("countries.code"))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    overview: Mapped[str] = mapped_column(Text)
    category_slug: Mapped[str] = mapped_column(ForeignKey("categories.slug"))
    countries: Mapped[list[str]] = mapped_column(JSON, default=list)
    # [{label, date: {value, precision}, storyId?}]
    timeline: Mapped[list[dict]] = mapped_column(JSON, default=list)
    # [{text, status: verified | reported | analysis}]
    key_points: Mapped[list[dict]] = mapped_column(JSON, default=list)
    why_it_matters: Mapped[str] = mapped_column(Text, default="")
    related: Mapped[list[str]] = mapped_column(JSON, default=list)
    origin: Mapped[str] = mapped_column(String(16), default="curated")
    position: Mapped[int] = mapped_column(Integer, default=0)


class Article(Base):
    __tablename__ = "articles"
    __table_args__ = (
        Index("ix_articles_date", "date_end", "date_start"),
        Index("ix_articles_search_text", "search_text", postgresql_using="gin", postgresql_ops={"search_text": "gin_trgm_ops"}),
        Index("ix_articles_search_vector", "search_vector", postgresql_using="gin"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Public id used in URLs and by the frontend.
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    headline: Mapped[str] = mapped_column(String(300))
    # Short summary or a permitted snippet from the feed; never full article text.
    summary: Mapped[str] = mapped_column(Text)
    category_slug: Mapped[str] = mapped_column(ForeignKey("categories.slug"), index=True)
    # When the event happened; for a report that gives no event date (event_dated False) it only
    # repeats the publication day. When it was published is published_at.
    date_value: Mapped[str] = mapped_column(String(10))
    date_precision: Mapped[str] = mapped_column(String(5))  # day | month | year
    end_value: Mapped[str | None] = mapped_column(String(10))
    end_precision: Mapped[str | None] = mapped_column(String(5))
    date_start: Mapped[date] = mapped_column(Date)
    date_end: Mapped[date] = mapped_column(Date)
    topics: Mapped[list[str]] = mapped_column(JSON, default=list)
    image_id: Mapped[str | None] = mapped_column(String(120))
    image_illustrative: Mapped[bool] = mapped_column(Boolean, default=False)
    significance: Mapped[int] = mapped_column(Integer, default=2)
    impact: Mapped[int] = mapped_column(Integer, default=2)
    event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id"), index=True)
    # curated = historical demonstration records; ingested = submitted by automation (n8n).
    origin: Mapped[str] = mapped_column(String(16), index=True)
    # Ingested only: the publisher's link (normalised) and when the publisher says it was published.
    canonical_url: Mapped[str | None] = mapped_column(String(1000), unique=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    author: Mapped[str | None] = mapped_column(String(200))
    language: Mapped[str | None] = mapped_column(String(12))
    ingestion_run_id: Mapped[int | None] = mapped_column(ForeignKey("ingestion_runs.id"))
    event_dated: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    # Set when the article was brought in to answer a historical search.
    discovery_id: Mapped[int | None] = mapped_column(ForeignKey("discovery_requests.id"), index=True)
    # See search_index.py.
    search_text: Mapped[str | None] = mapped_column(Text)
    search_vector: Mapped[str | None] = mapped_column(TSVECTOR, deferred=True)
    sort_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class SearchWord(Base):
    """A word some story uses (see search_index.py), to suggest corrections for misspelt searches."""

    __tablename__ = "search_words"
    __table_args__ = (Index("ix_search_words_word", "word", postgresql_using="gin", postgresql_ops={"word": "gin_trgm_ops"}),)
    word: Mapped[str] = mapped_column(String(40), primary_key=True)


class ArticleCountry(Base):
    __tablename__ = "article_countries"
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    country_code: Mapped[str] = mapped_column(ForeignKey("countries.code"), primary_key=True, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ArticlePlace(Base):
    __tablename__ = "article_places"
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), primary_key=True, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ArticleOrganisation(Base):
    __tablename__ = "article_organisations"
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    organisation_id: Mapped[str] = mapped_column(ForeignKey("organisations.id"), primary_key=True, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ArticleCategory(Base):
    """Every category an article belongs to: one primary (also kept in articles.category_slug), any
    number of secondary top-level categories, and any number of subcategories."""

    __tablename__ = "article_categories"
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    category_slug: Mapped[str] = mapped_column(ForeignKey("categories.slug"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(12))  # primary | secondary | sub
    position: Mapped[int] = mapped_column(Integer, default=0)


class ArticleLink(Base):
    """
    One source of an article. Headline, author and publication date are stored only as printed on
    the page, once it has been read. `verification` is `verified` only after a real check (`checked_on`
    and `check_method` say when and how); ingestion can never set it. Wikipedia is always background.
    """

    __tablename__ = "article_links"
    __table_args__ = (UniqueConstraint("article_id", "url", name="article_links_article_url_key"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), index=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id"), index=True)
    url: Mapped[str] = mapped_column(String(1000))
    kind: Mapped[str] = mapped_column(String(16))
    position: Mapped[int] = mapped_column(Integer, default=0)
    role: Mapped[str] = mapped_column(String(16), default="primary", server_default="primary")  # primary | secondary | background
    # news-report | official-page | official-document | press-release | statement | research-paper | court-ruling | data | reference
    source_type: Mapped[str | None] = mapped_column(String(24))
    headline: Mapped[str | None] = mapped_column(String(300))
    author: Mapped[str | None] = mapped_column(String(200))
    published_value: Mapped[str | None] = mapped_column(String(10))
    published_precision: Mapped[str | None] = mapped_column(String(5))
    verification: Mapped[str] = mapped_column(String(16), default="unverified", server_default="unverified", index=True)
    checked_on: Mapped[date | None] = mapped_column(Date)
    check_method: Mapped[str | None] = mapped_column(String(16))  # http | browser


class DiscoveryRequest(Base):
    """A historical search the archive could not answer, waiting for the future n8n workflow.
    Holds only what was searched, never who searched it."""

    __tablename__ = "discovery_requests"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True)  # hash of the query: one row per search
    query: Mapped[dict] = mapped_column(JSON)
    # waiting | running | done | failed
    status: Mapped[str] = mapped_column(String(12), default="waiting", server_default="waiting", index=True)
    message: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class IngestionRun(Base):
    """One automation submission (operational ledger)."""

    __tablename__ = "ingestion_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workflow: Mapped[str] = mapped_column(String(80))
    external_run_id: Mapped[str | None] = mapped_column(String(120))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    received: Mapped[int] = mapped_column(Integer, default=0)
    created: Mapped[int] = mapped_column(Integer, default=0)
    duplicates: Mapped[int] = mapped_column(Integer, default=0)
    rejected: Mapped[int] = mapped_column(Integer, default=0)
    # [{index, reason}] for rejected items (no payload copies).
    problems: Mapped[list[dict]] = mapped_column(JSON, default=list)


# ---- My Pulse (per user) ------------------------------------------------------------------------


class Bookmark(Base):
    __tablename__ = "bookmarks"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Follow(Base):
    __tablename__ = "follows"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)  # countries | categories | topics
    value: Mapped[str] = mapped_column(String(200), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ReadingLog(Base):
    """One opening of a story. Counts toward the streak only once the server accepts it as read."""

    __tablename__ = "reading_logs"
    __table_args__ = (
        Index("ix_reading_logs_user_started", "user_id", "started_at"),
        Index("ix_reading_logs_user_day", "user_id", "local_day"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    active_seconds: Mapped[int | None] = mapped_column(Integer)
    # The reader's calendar day when it was completed; set only when it counts.
    local_day: Mapped[date | None] = mapped_column(Date)
    counted: Mapped[bool] = mapped_column(Boolean, default=False)
    # "Clear history" hides openings from the list; streak days stay intact.
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)


class UserPrefs(Base):
    __tablename__ = "user_prefs"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    notify: Mapped[dict] = mapped_column(JSON, default=dict)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


__all__ = [
    "Article",
    "ArticleCategory",
    "ArticleCountry",
    "ArticleLink",
    "ArticleOrganisation",
    "ArticlePlace",
    "Bookmark",
    "Category",
    "CategoryAlias",
    "Country",
    "DiscoveryRequest",
    "Event",
    "Follow",
    "IngestionRun",
    "Organisation",
    "Place",
    "ReadingLog",
    "Region",
    "Source",
    "UserPrefs",
]
