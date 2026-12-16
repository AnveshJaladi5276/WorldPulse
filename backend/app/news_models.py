"""News and personal tables: taxonomy, sources, articles, events, ingestion ledger, My Pulse.

Articles and events are separate (brief §12.3). Dates keep their precision (brief §14.1): the
original value ("2010-07"), its precision, and the first/last day it could mean, for range queries.
"""

from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base
from .models import utcnow


class Region(Base):
    __tablename__ = "regions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    blurb: Mapped[str] = mapped_column(String(200), default="")


class Country(Base):
    __tablename__ = "countries"
    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    region_id: Mapped[str] = mapped_column(ForeignKey("regions.id"))


class Category(Base):
    __tablename__ = "categories"
    slug: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    short: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(String(300), default="")
    related: Mapped[list[str]] = mapped_column(JSON, default=list)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Source(Base):
    """A publisher or reference site. Ingested sources are registered on first sight."""

    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160), unique=True)
    homepage: Mapped[str | None] = mapped_column(String(500))
    kind: Mapped[str] = mapped_column(String(16), default="publisher")  # reference | official | publisher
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
    __table_args__ = (Index("ix_articles_date", "date_end", "date_start"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Public id used in URLs and by the frontend.
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    headline: Mapped[str] = mapped_column(String(300))
    # Short summary or a permitted snippet from the feed; never full article text.
    summary: Mapped[str] = mapped_column(Text)
    category_slug: Mapped[str] = mapped_column(ForeignKey("categories.slug"), index=True)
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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class ArticleCountry(Base):
    __tablename__ = "article_countries"
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True)
    country_code: Mapped[str] = mapped_column(ForeignKey("countries.code"), primary_key=True, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ArticleLink(Base):
    """Where to read the original: one or more links per article."""

    __tablename__ = "article_links"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id", ondelete="CASCADE"), index=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id"))
    url: Mapped[str] = mapped_column(String(1000))
    kind: Mapped[str] = mapped_column(String(16))
    position: Mapped[int] = mapped_column(Integer, default=0)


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
    "ArticleCountry",
    "ArticleLink",
    "Bookmark",
    "Category",
    "Country",
    "Event",
    "Follow",
    "IngestionRun",
    "ReadingLog",
    "Region",
    "Source",
    "UserPrefs",
]
