from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_engine
from app.news_models import Article, IngestionRun, ReadingLog
from app.news_seed import load_seed, seed_curated
from app.routes_ingest import canonical_url, clean_text
from app.routes_me import streaks

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def db() -> Session:
    return Session(get_engine())


@pytest.fixture()
def news(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "wp_ingest_token", TOKEN)
    with db() as s:
        seed_curated(s)
    return client


def sign_in(client, mailer, email="reader@example.com"):
    assert client.post("/auth/otp/request", json={"email": email}).status_code == 200
    assert client.post("/auth/otp/verify", json={"email": email, "code": mailer.last_code}).status_code == 200


def item(**over):
    base = {
        "url": "https://News.example.com/world/story-1/?utm_source=rss&id=7#top",
        "title": "  <b>Leaders</b> meet &amp; agree  ",
        "summary": "<p>A short snippet.</p>",
        "publishedAt": "2026-12-15T09:30:00Z",
        "source": {"name": "Example News", "homepage": "https://news.example.com"},
        "category": "politics",
        "countries": ["in", "FR"],
        "topics": ["Summits"],
    }
    base.update(over)
    return base


# ---- curated seed + read API ----------------------------------------------------------------


def test_seed_is_idempotent_and_complete(news):
    data = load_seed()
    with db() as s:
        again = seed_curated(s)
        assert again == {"created": 0, "updated": len(data["stories"])}
        assert s.query(Article).count() == len(data["stories"])
    status = news.get("/news/status").json()
    assert status["curated"] == len(data["stories"]) and status["ingested"] == 0


def test_taxonomy(news):
    t = news.get("/news/taxonomy").json()
    top = [c for c in t["categories"] if "parent" not in c]
    assert len(top) == 20 and top[0]["slug"] == "politics-governance"
    assert {"alias": "politics", "to": "politics-governance"} in t["aliases"]
    continents = [r for r in t["regions"] if r["kind"] == "continent"]
    assert [r["id"] for r in continents] == ["asia", "europe", "africa", "north-america", "south-america", "oceania", "antarctica"]
    assert any(r["id"] == "southern-asia" and r["parent"] == "asia" for r in t["regions"])
    assert len(t["countries"]) == 251  # 249 ISO 3166-1 entries + EU + the historical Soviet Union
    india = next(c for c in t["countries"] if c["code"] == "IN")
    assert india["region"] == "asia" and india["subregion"] == "southern-asia" and india["alpha3"] == "IND"


def test_story_shape_matches_frontend(news):
    s = news.get("/news/articles/paris-agreement-adopted").json()
    assert s["date"] == {"value": "2015-12-12", "precision": "day"}
    assert s["countries"] == ["FR"] and s["eventId"] == "paris-agreement" and s["origin"] == "curated"
    assert [(x["publisher"], x["role"]) for x in s["sources"]] == [
        ("UNFCCC", "primary"), ("Al Jazeera", "secondary"), ("Wikipedia", "background"), ("UNFCCC", "background"),
    ]
    assert s["image"]["id"].startswith("07-")
    assert news.get("/news/articles/nope").status_code == 404


def test_search_filters_and_sort(news):
    get = lambda **p: news.get("/news/articles", params=p).json()  # noqa: E731
    assert get(limit=1)["items"][0]["id"] == "nato-hague-2025"
    assert get(sort="oldest", limit=1)["items"][0]["id"] == "un-founded"
    webb = {i["id"] for i in get(q="webb")["items"]}
    assert {"webb-launch", "webb-first-images"} <= webb
    health = get(category="health-medicine")["items"]
    assert health and all(i["category"] == "health-medicine" or "health-medicine" in i["secondary"] for i in health)
    assert all("IN" in i["countries"] for i in get(country="IN")["items"])
    assert "mandela-released" in {i["id"] for i in get(region="africa")["items"]}
    # month-precision story overlaps a single day inside it
    assert "pakistan-floods-2010" in {i["id"] for i in get(**{"from": "2010-07-15", "to": "2010-07-15"})["items"]}
    assert get(q="japan")["total"] >= 2  # country name
    assert get(q="wikipedia", limit=1)["total"] > 10  # publisher
    page = get(limit=5, offset=5)
    assert len(page["items"]) == 5 and page["total"] == len(load_seed()["stories"])


def test_events(news):
    ev = news.get("/news/events").json()["items"]
    assert ev[0]["id"] == "jwst" and len(ev) == 6
    covid = news.get("/news/events/covid-19").json()
    assert {k["status"] for k in covid["keyPoints"]} <= {"verified", "reported", "analysis"}
    assert news.get("/news/events/none").status_code == 404


# ---- ingestion ---------------------------------------------------------------------------------


def test_ingest_requires_token(news, monkeypatch):
    body = {"workflow": "test", "articles": [item()]}
    assert news.post("/ingest/articles", json=body).status_code == 401
    assert news.post("/ingest/articles", json=body, headers={"Authorization": "Bearer wrong"}).status_code == 401
    monkeypatch.setattr(get_settings(), "wp_ingest_token", "")
    assert news.post("/ingest/articles", json=body, headers=AUTH).status_code == 503


def test_ingest_creates_cleans_and_is_idempotent(news):
    r = news.post("/ingest/articles", json={"workflow": "WP-02", "runId": "exec-1", "articles": [item()]}, headers=AUTH).json()
    assert r["results"][0]["status"] == "created"
    slug = r["results"][0]["id"]
    s = news.get(f"/news/articles/{slug}").json()
    assert s["headline"] == "Leaders meet & agree"
    assert s["summary"] == "A short snippet."
    assert s["sources"] == [{
        "publisher": "Example News", "url": "https://news.example.com/world/story-1?id=7", "kind": "publisher",
        # The feed's own title and day; still unverified (nobody has read the page).
        "role": "primary", "verification": "unverified", "headline": "Leaders meet & agree", "published": {"value": "2026-12-15", "precision": "day"},
    }]
    assert s["sourceStatus"] == "needs-verification"
    assert s["countries"] == ["IN", "FR"] and s["origin"] == "ingested"
    assert s["date"] == {"value": "2026-12-15", "precision": "day"} and s["publishedAt"].startswith("2026-12-15T09:30")
    # Same link again (different tracking params) and a duplicate inside one batch.
    again = news.post(
        "/ingest/articles",
        json={"workflow": "WP-02", "articles": [item(url="https://news.example.com/world/story-1?id=7&utm_medium=x"), item(url="https://a.example/x"), item(url="https://a.example/x/")]},
        headers=AUTH,
    ).json()
    assert [x["status"] for x in again["results"]] == ["duplicate", "created", "duplicate"]
    assert again["results"][0]["id"] == slug
    assert news.get("/news/status").json()["ingested"] == 2
    runs = news.get("/ingest/runs", headers=AUTH).json()["items"]
    assert runs[0]["created"] == 1 and runs[0]["duplicates"] == 2 and runs[1]["runId"] == "exec-1"


def test_ingest_rejects_bad_items_individually(news):
    future = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    bad = [
        item(url="ftp://x.example/a"),
        item(url="https://u:p@x.example/a"),
        item(url="https://x.example/b", category="gossip"),
        item(url="https://x.example/c", countries=["ZZ"]),
        item(url="https://x.example/d", publishedAt=future),
        item(url="https://x.example/e", publishedAt="2026-12-15T09:30:00"),  # no time zone
        item(url="https://x.example/f", title="<p> </p>"),
        item(url="https://x.example/g", eventId="nope"),
        {"url": "https://x.example/h"},
        item(url="https://x.example/ok"),
    ]
    r = news.post("/ingest/articles", json={"workflow": "t", "articles": bad}, headers=AUTH).json()
    assert [x["status"] for x in r["results"]] == ["rejected"] * 9 + ["created"]
    assert all(x.get("reason") for x in r["results"][:9])
    assert r["run"]["rejected"] == 9 and len(r["run"]["problems"]) == 9
    too_many = {"workflow": "t", "articles": [item(url=f"https://x.example/{i}") for i in range(101)]}
    assert news.post("/ingest/articles", json=too_many, headers=AUTH).status_code == 422


def test_ingest_trims_long_snippets(news):
    r = news.post("/ingest/articles", json={"workflow": "t", "articles": [item(summary="word " * 400)]}, headers=AUTH).json()
    s = news.get(f"/news/articles/{r['results'][0]['id']}").json()
    assert len(s["summary"]) <= 601 and s["summary"].endswith("…")


def test_url_and_text_helpers():
    assert canonical_url("HTTPS://Example.COM:443/a/b/?b=2&utm_campaign=z&a=1#frag") == "https://example.com/a/b?b=2&a=1"
    assert canonical_url("http://example.com") == "http://example.com/"
    with pytest.raises(ValueError):
        canonical_url("javascript:alert(1)")
    assert clean_text("<script>x</script> a &lt;b&gt;\n c") == "x a <b> c"


# ---- My Pulse -------------------------------------------------------------------------------------


def test_me_requires_sign_in(news):
    assert news.get("/me/pulse").status_code == 401
    assert news.post("/me/bookmarks", json={"id": "apollo-11", "saved": True}).status_code == 401
    assert news.post("/me/reads", json={"id": "apollo-11"}).status_code == 401


def test_bookmarks_follows_prefs(news, mailer):
    sign_in(news, mailer)
    assert news.post("/me/bookmarks", json={"id": "apollo-11", "saved": True}).status_code == 200
    assert news.post("/me/bookmarks", json={"id": "apollo-11", "saved": True}).status_code == 200  # idempotent
    assert news.post("/me/bookmarks", json={"id": "missing", "saved": True}).status_code == 404
    news.post("/me/follows", json={"kind": "categories", "value": "space", "on": True})
    news.post("/me/follows", json={"kind": "countries", "value": "IN", "on": True})
    news.post("/me/follows", json={"kind": "countries", "value": "IN", "on": False})
    assert news.post("/me/follows", json={"kind": "people", "value": "x", "on": True}).status_code == 422
    p = news.post("/me/prefs", json={"notify": {"breaking": False, "bogus": True}, "timezone": "Asia/Kolkata"}).json()
    assert p["notify"]["breaking"] is False and "bogus" not in p["notify"] and p["timezone"] == "Asia/Kolkata"
    assert news.post("/me/prefs", json={"timezone": "../../etc"}).json()["timezone"] == "UTC"
    me = news.get("/me/pulse").json()
    assert [x["id"] for x in me["saved"]] == ["apollo-11"]
    assert me["follows"] == {"countries": [], "categories": ["space"], "topics": []}
    assert me["notify"]["breaking"] is False
    news.post("/me/bookmarks", json={"id": "apollo-11", "saved": False})
    assert news.get("/me/pulse").json()["saved"] == []


def backdate(read_id: int, seconds: float) -> None:
    with db() as s:
        s.execute(update(ReadingLog).where(ReadingLog.id == read_id).values(started_at=ReadingLog.started_at - timedelta(seconds=seconds)))
        s.commit()


def test_reading_counts_only_after_real_time(news, mailer):
    sign_in(news, mailer)
    rid = news.post("/me/reads", json={"id": "apollo-11", "timezone": "Asia/Kolkata"}).json()["readId"]
    # Claiming 10 s when only ~0 s passed on the server is refused.
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 10}).status_code == 422
    backdate(rid, 11)
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 9}).status_code == 422  # not enough active time
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 60}).status_code == 422  # more than really passed
    done = news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 10}).json()
    assert done["counted"] is True and done["streak"]["readToday"] == 1
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 10}).status_code == 409
    # The same story again today doesn't count twice.
    rid2 = news.post("/me/reads", json={"id": "apollo-11", "timezone": "Asia/Kolkata"}).json()["readId"]
    backdate(rid2, 12)
    assert news.post(f"/me/reads/{rid2}/complete", json={"activeSeconds": 11}).json()["counted"] is False
    # Two more different stories complete the day.
    for sid in ("sputnik-1", "hubble-launch"):
        r = news.post("/me/reads", json={"id": sid, "timezone": "Asia/Kolkata"}).json()["readId"]
        backdate(r, 10.2)
        last = news.post(f"/me/reads/{r}/complete", json={"activeSeconds": 10}).json()
    assert last["streak"]["current"] == 1 and last["streak"]["readToday"] == 3
    me = news.get("/me/pulse", params={"tz": "Asia/Kolkata"}).json()
    assert sorted(me["reads"][last["day"]]) == ["apollo-11", "hubble-launch", "sputnik-1"]
    assert me["history"][0]["id"] == "hubble-launch" and len(me["history"]) == 3
    # Clearing history keeps the streak.
    assert news.post("/me/history/clear").status_code == 204
    me = news.get("/me/pulse", params={"tz": "Asia/Kolkata"}).json()
    assert me["history"] == [] and me["streak"]["current"] == 1


def test_readings_are_private(news, mailer):
    sign_in(news, mailer, "a@example.com")
    rid = news.post("/me/reads", json={"id": "apollo-11"}).json()["readId"]
    news.cookies.clear()
    sign_in(news, mailer, "b@example.com")
    backdate(rid, 11)
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 10}).status_code == 404


def test_stale_readings_cannot_complete(news, mailer):
    sign_in(news, mailer)
    rid = news.post("/me/reads", json={"id": "apollo-11"}).json()["readId"]
    backdate(rid, 7 * 3600)
    assert news.post(f"/me/reads/{rid}/complete", json={"activeSeconds": 20}).status_code == 409


def test_streak_math():
    d = date(2026, 12, 16)
    days = {d - timedelta(days=1), d - timedelta(days=2), d - timedelta(days=5)}
    assert streaks(days, d) == (2, 2)
    assert streaks(days | {d}, d) == (3, 3)
    assert streaks({d - timedelta(days=3)}, d) == (0, 1)


def test_ingestion_never_touches_curated(news):
    news.post("/ingest/articles", json={"workflow": "t", "articles": [item()]}, headers=AUTH)
    with db() as s:
        seed_curated(s)
        assert s.scalar(select(Article).where(Article.origin == "ingested")) is not None
        assert s.query(IngestionRun).count() == 1
