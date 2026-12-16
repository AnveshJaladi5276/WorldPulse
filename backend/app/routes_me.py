"""My Pulse for the signed-in user: saved stories, follows, reading history, streak, preferences.

GET  /me/pulse?tz=Area/City           everything My Pulse shows, with the streak computed here
POST /me/bookmarks        { id, saved }
POST /me/follows          { kind, value, on }
POST /me/prefs            { notify?, timezone? }
POST /me/history/clear    hides past openings (streak days are kept)
POST /me/reads            { id, timezone }        → { readId }   the reader opened a story
POST /me/reads/{readId}/complete { activeSeconds } → { counted, ... }

The streak rule (3 different stories a day, each read for 10 s) is enforced here: a reading counts
only if at least 10 s really passed on the server between opening and completing it, and the
reported active time fits inside that. Each story counts once per day.
"""

import re
from datetime import date, datetime, timedelta
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update

from .deps import DB, CurrentUser
from .models import aware, utcnow
from .news_models import Article, Bookmark, Follow, ReadingLog, UserPrefs

router = APIRouter(prefix="/me", tags=["my-pulse"])

STORIES_PER_DAY = 3
SECONDS_PER_STORY = 10
MAX_OPENINGS_PER_DAY = 500
STALE_AFTER = timedelta(hours=6)
NOTIFY_KEYS = ("breaking", "followedTopics", "followedCountries", "eventUpdates", "savedStories")
DEFAULT_NOTIFY = {"breaking": True, "followedTopics": True, "followedCountries": True, "eventUpdates": True, "savedStories": False}
TZ_NAME = re.compile(r"^[A-Za-z0-9_+\-]+(/[A-Za-z0-9_+\-]+){0,2}$")


def zone(name: str | None) -> ZoneInfo:
    if name and len(name) <= 64 and TZ_NAME.match(name):
        try:
            return ZoneInfo(name)
        except (ZoneInfoNotFoundError, ValueError):
            pass
    return ZoneInfo("UTC")


def _article(db, slug: str) -> Article:
    art = db.scalar(select(Article).where(Article.slug == slug))
    if art is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such story.")
    return art


def streaks(days: set[date], today: date) -> tuple[int, int]:
    """(current, longest). Today not being complete yet doesn't break the streak."""
    day = today if today in days else today - timedelta(days=1)
    current = 0
    while day in days:
        current += 1
        day -= timedelta(days=1)
    longest = run = 0
    prev: date | None = None
    for d in sorted(days):
        run = run + 1 if prev and d - prev == timedelta(days=1) else 1
        longest = max(longest, run)
        prev = d
    return current, longest


def _read_log(db, user_id: int) -> dict[date, list[str]]:
    rows = db.execute(
        select(ReadingLog.local_day, Article.slug)
        .join(Article, Article.id == ReadingLog.article_id)
        .where(ReadingLog.user_id == user_id, ReadingLog.counted.is_(True))
        .order_by(ReadingLog.completed_at)
    )
    log: dict[date, list[str]] = {}
    for day, slug in rows:
        log.setdefault(day, []).append(slug)
    return log


def _streak_summary(db, user_id: int, tz: ZoneInfo) -> dict:
    log = _read_log(db, user_id)
    today = datetime.now(tz).date()
    current, longest = streaks({d for d, ids in log.items() if len(ids) >= STORIES_PER_DAY}, today)
    return {"current": current, "longest": longest, "today": today.isoformat(), "readToday": len(log.get(today, []))}


@router.get("/pulse")
def my_pulse(db: DB, user: CurrentUser, tz: Annotated[str | None, Query(max_length=64)] = None):
    prefs = db.get(UserPrefs, user.id)
    zone_ = zone(tz or (prefs.timezone if prefs else None))
    saved = db.execute(
        select(Article.slug, Bookmark.created_at).join(Article, Article.id == Bookmark.article_id).where(Bookmark.user_id == user.id).order_by(Bookmark.created_at.desc())
    ).all()
    last_open = (
        select(ReadingLog.article_id, func.max(ReadingLog.started_at).label("at"))
        .where(ReadingLog.user_id == user.id, ReadingLog.hidden.is_(False))
        .group_by(ReadingLog.article_id)
        .subquery()
    )
    history = db.execute(select(Article.slug, last_open.c.at).join(last_open, last_open.c.article_id == Article.id).order_by(last_open.c.at.desc()).limit(100)).all()
    follows: dict[str, list[str]] = {"countries": [], "categories": [], "topics": []}
    for f in db.scalars(select(Follow).where(Follow.user_id == user.id).order_by(Follow.created_at)):
        follows.setdefault(f.kind, []).append(f.value)
    reads = {d.isoformat(): ids for d, ids in _read_log(db, user.id).items()}
    return {
        "email": user.email,
        "saved": [{"id": s, "at": int(aware(at).timestamp() * 1000)} for s, at in saved],
        "history": [{"id": s, "at": int(aware(at).timestamp() * 1000)} for s, at in history],
        "follows": follows,
        "reads": reads,
        "notify": {**DEFAULT_NOTIFY, **(prefs.notify if prefs else {})},
        "streak": _streak_summary(db, user.id, zone_),
        "rule": {"storiesPerDay": STORIES_PER_DAY, "secondsPerStory": SECONDS_PER_STORY},
    }


class BookmarkIn(BaseModel):
    id: str = Field(max_length=100)
    saved: bool


@router.post("/bookmarks")
def set_bookmark(body: BookmarkIn, db: DB, user: CurrentUser):
    art = _article(db, body.id)
    exists = db.get(Bookmark, (user.id, art.id))
    if body.saved and not exists:
        db.add(Bookmark(user_id=user.id, article_id=art.id))
    elif not body.saved and exists:
        db.delete(exists)
    db.commit()
    return {"id": body.id, "saved": body.saved}


class FollowIn(BaseModel):
    kind: Literal["countries", "categories", "topics"]
    value: str = Field(min_length=1, max_length=200)
    on: bool


@router.post("/follows")
def set_follow(body: FollowIn, db: DB, user: CurrentUser):
    exists = db.get(Follow, (user.id, body.kind, body.value))
    if body.on and not exists:
        if db.scalar(select(func.count()).select_from(Follow).where(Follow.user_id == user.id)) >= 300:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="You follow too many things already.")
        db.add(Follow(user_id=user.id, kind=body.kind, value=body.value))
    elif not body.on and exists:
        db.delete(exists)
    db.commit()
    return body.model_dump()


class PrefsIn(BaseModel):
    notify: dict[str, bool] | None = None
    timezone: str | None = Field(default=None, max_length=64)


@router.post("/prefs")
def set_prefs(body: PrefsIn, db: DB, user: CurrentUser):
    prefs = db.get(UserPrefs, user.id) or UserPrefs(user_id=user.id, notify={})
    if body.notify is not None:
        prefs.notify = {**(prefs.notify or {}), **{k: v for k, v in body.notify.items() if k in NOTIFY_KEYS}}
    if body.timezone is not None:
        prefs.timezone = zone(body.timezone).key
    prefs.updated_at = utcnow()
    db.merge(prefs)
    db.commit()
    return {"notify": {**DEFAULT_NOTIFY, **prefs.notify}, "timezone": prefs.timezone}


@router.post("/history/clear", status_code=status.HTTP_204_NO_CONTENT)
def clear_history(db: DB, user: CurrentUser):
    db.execute(update(ReadingLog).where(ReadingLog.user_id == user.id).values(hidden=True))
    db.commit()


class ReadStartIn(BaseModel):
    id: str = Field(max_length=100)
    timezone: str | None = Field(default=None, max_length=64)


@router.post("/reads")
def start_read(body: ReadStartIn, db: DB, user: CurrentUser):
    art = _article(db, body.id)
    since = utcnow() - timedelta(days=1)
    if db.scalar(select(func.count()).select_from(ReadingLog).where(ReadingLog.user_id == user.id, ReadingLog.started_at >= since)) >= MAX_OPENINGS_PER_DAY:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many stories opened today.")
    log = ReadingLog(user_id=user.id, article_id=art.id, timezone=zone(body.timezone).key)
    db.add(log)
    # Old, never-completed openings can't be completed any more; drop them to keep the table small.
    db.execute(delete(ReadingLog).where(ReadingLog.user_id == user.id, ReadingLog.completed_at.is_(None), ReadingLog.started_at < utcnow() - timedelta(days=30)))
    db.commit()
    return {"readId": log.id, "secondsNeeded": SECONDS_PER_STORY}


class ReadDoneIn(BaseModel):
    activeSeconds: int = Field(ge=0, le=6 * 3600)


@router.post("/reads/{read_id}/complete")
def complete_read(read_id: int, body: ReadDoneIn, db: DB, user: CurrentUser):
    log = db.get(ReadingLog, read_id)
    if log is None or log.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No such reading.")
    if log.completed_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Already completed.")
    now = utcnow()
    elapsed = (now - aware(log.started_at)).total_seconds()
    if elapsed > STALE_AFTER.total_seconds():
        raise HTTPException(status.HTTP_409_CONFLICT, detail="This reading is too old to complete.")
    # Both clocks must agree that the reader spent the time: the server's elapsed time, and the
    # browser's active (visible) seconds, which can never exceed what really passed.
    if elapsed + 0.5 < SECONDS_PER_STORY or body.activeSeconds < SECONDS_PER_STORY or body.activeSeconds > elapsed + 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Not read long enough to count.")
    tz = zone(log.timezone)
    day = now.astimezone(tz).date()
    already = db.scalar(
        select(func.count()).select_from(ReadingLog).where(
            ReadingLog.user_id == user.id, ReadingLog.article_id == log.article_id, ReadingLog.local_day == day, ReadingLog.counted.is_(True)
        )
    )
    log.completed_at = now
    log.active_seconds = body.activeSeconds
    log.local_day = day
    log.counted = not already
    db.commit()
    return {"counted": log.counted, "day": day.isoformat(), "streak": _streak_summary(db, user.id, tz)}
