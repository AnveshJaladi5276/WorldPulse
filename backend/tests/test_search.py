"""The three-day default feed, historical search over the whole archive, and discovery requests."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, text, update

from app.config import get_settings
from app.news_models import Article
from app.search_index import index_missing
from tests.test_news import AUTH, db, item, news, sign_in  # noqa: F401  (news is a fixture)


def send(news, *articles, **batch):  # noqa: F811
    r = news.post("/ingest/articles", json={"workflow": "t", "articles": list(articles), **batch}, headers=AUTH)
    assert r.status_code == 200, r.text
    return r.json()["results"]


def local(days_ago: int, at: time, tz: str = "UTC") -> str:
    """That time on that day of the reader's calendar, never in the future."""
    z = ZoneInfo(tz)
    moment = datetime.combine(datetime.now(z).date() - timedelta(days=days_ago), at, z)
    return min(moment, datetime.now(UTC)).isoformat()


def titles(r) -> list[str]:
    assert r.status_code == 200, r.text
    return [x["headline"] for x in r.json()["items"]]


# ---- the default feed ------------------------------------------------------------------------


def test_latest_is_empty_rather_than_filled_with_old_stories(news):  # noqa: F811
    r = news.get("/news/latest").json()
    assert r["total"] == 0 and r["items"] == []
    today = datetime.now(UTC).date()
    assert r["window"] == {"from": (today - timedelta(days=2)).isoformat(), "to": today.isoformat(), "timeZone": "UTC"}


@pytest.mark.parametrize("tz", ["UTC", "Asia/Kolkata", "America/Los_Angeles"])
def test_latest_is_three_calendar_days_in_the_readers_zone(news, tz):  # noqa: F811
    send(
        news,
        item(url="https://x.example/4", title="Four days ago", publishedAt=local(4, time(12), tz)),
        item(url="https://x.example/3", title="Just before", publishedAt=local(3, time(23, 59, 59), tz)),
        item(url="https://x.example/2", title="Just inside", publishedAt=local(2, time(0), tz)),
        item(url="https://x.example/1", title="Yesterday", publishedAt=local(1, time(12), tz)),
        item(url="https://x.example/0", title="Today", publishedAt=local(0, time(0), tz)),
    )
    assert titles(news.get("/news/latest", params={"tz": tz})) == ["Today", "Yesterday", "Just inside"]
    page = news.get("/news/latest", params={"tz": tz, "limit": 1, "offset": 1})
    assert titles(page) == ["Yesterday"] and page.json()["total"] == 3
    # The older ones are still there, by search.
    assert titles(news.get("/news/search", params={"q": "four days ago"})) == ["Four days ago"]


def test_unknown_time_zone(news):  # noqa: F811
    for tz in ("Mars/Base", "../../etc/passwd", ""):
        assert news.get("/news/latest", params={"tz": tz}).status_code == 422


def test_new_article_about_an_old_event_is_latest(news):  # noqa: F811
    send(
        news,
        item(url="https://x.example/a", title="Twenty years on", publishedAt=local(0, time(0)), eventDate="2006-07-11"),
        item(url="https://x.example/b", title="Old article", publishedAt="2006-07-12T10:00:00Z"),
    )
    latest = news.get("/news/latest").json()["items"]
    assert [x["headline"] for x in latest] == ["Twenty years on"]
    assert latest[0]["date"] == {"value": "2006-07-11", "precision": "day"} and latest[0]["eventDated"] is True

    def on(day, field):
        return titles(news.get("/news/search", params={"from": day, "to": day, "dateField": field}))

    assert on("2006-07-11", "event") == ["Twenty years on"]
    assert on("2006-07-12", "published") == ["Old article"]
    assert "Twenty years on" not in on("2006-07-11", "published")
    assert "Old article" not in on("2006-07-12", "event")


def test_bad_event_dates_are_rejected(news):  # noqa: F811
    got = send(news, *(item(url=f"https://x.example/{i}", eventDate=d) for i, d in enumerate(["2023-02-30", "July", "2023-1-1"])))
    assert [x["status"] for x in got] == ["rejected"] * 3


# ---- historical search -----------------------------------------------------------------------


def test_search_covers_everything_stored(news):  # noqa: F811
    r = news.get("/news/search", params={"q": "apollo moon"}).json()
    assert r["match"] == "exact" and r["items"][0]["id"] == "apollo-11"
    assert r["discovery"] == {"needed": False, "available": False}
    ids = lambda **p: {x["id"] for x in news.get("/news/search", params={"limit": 100, **p}).json()["items"]}  # noqa: E731
    assert "apollo-11" in ids(**{"from": "1969-07-20", "to": "1969-07-20"})
    assert "apollo-11" in ids(monthDay="07-20") and "apollo-11" in ids(country="US") and "apollo-11" in ids(q="NASA")
    assert "apollo-11" in ids(q="apollo", year=1969)
    assert news.get("/news/search", params={"q": "apollo", "year": 1801}).json()["match"] == "closest"
    assert ids(country="nowhere") == set()


def test_search_folds_accents_and_treats_wildcards_as_text(news):  # noqa: F811
    send(news, item(url="https://x.example/a", title="São Tomé votes"))
    assert titles(news.get("/news/search", params={"q": "sao tome"})) == ["São Tomé votes"]
    assert news.get("/news/search", params={"q": "qqj%qqj"}).json()["total"] == 0


def test_headline_matches_come_first(news):  # noqa: F811
    send(
        news,
        item(url="https://x.example/a", title="Zanzibar ferry opens", publishedAt="2020-01-01T00:00:00Z"),
        item(url="https://x.example/b", title="Other", summary="A zanzibar ferry is mentioned.", publishedAt="2021-01-01T00:00:00Z"),
    )
    assert titles(news.get("/news/search", params={"q": "zanzibar ferry"})) == ["Zanzibar ferry opens", "Other"]
    assert titles(news.get("/news/search", params={"q": "zanzibar ferry", "sort": "newest"})) == ["Other", "Zanzibar ferry opens"]


def test_closest_results_are_labelled_and_discovery_is_needed(news):  # noqa: F811
    r = news.get("/news/search", params={"from": "1969-07-03", "to": "1969-07-03"}).json()
    assert r["match"] == "closest" and "apollo-11" in [x["id"] for x in r["items"]]
    assert r["discovery"]["needed"] is True and r["discovery"]["available"] is False
    assert r["discovery"]["query"] == {"from": "1969-07-03", "to": "1969-07-03"}
    r = news.get("/news/search", params={"q": "apollo qwertyuiop"}).json()
    assert r["match"] == "closest" and "apollo-11" in [x["id"] for x in r["items"]]
    r = news.get("/news/search", params={"q": "qwertyuiop"}).json()
    assert r["match"] == "none" and r["items"] == [] and r["discovery"]["needed"] is True and r["discovery"]["message"]


def test_no_ceiling_and_stable_pages(news):  # noqa: F811
    """More than the old 5,000 limit, read page by page from the database."""
    with db() as s:
        s.execute(text(
            "INSERT INTO articles (slug, headline, summary, category_slug, date_value, date_precision, date_start, date_end, topics,"
            " significance, impact, origin, canonical_url, published_at, created_at, image_illustrative, event_dated)"
            " SELECT 'bulk-'||i, 'Bulkword number '||i, '', 'science-research', '2001-01-01', 'day', '2001-01-01', '2001-01-01', '[]',"
            " 2, 2, 'ingested', 'https://bulk.example/'||i, '2001-01-01T00:00:00Z', now(), false, false FROM generate_series(1, 5200) i"
        ))
        s.commit()
        assert index_missing(s) == 5200
    first = news.get("/news/search", params={"q": "bulkword", "limit": 100}).json()
    assert first["total"] == 5200
    seen = {x["id"] for x in first["items"]}
    for offset in (100, 5000, 5100):
        page = news.get("/news/search", params={"q": "bulkword", "limit": 100, "offset": offset}).json()["items"]
        assert len(page) == 100 and not seen & {x["id"] for x in page}
        seen |= {x["id"] for x in page}
    assert news.get("/news/latest").json()["total"] == 0


def test_facets_calendar_ids_related(news):  # noqa: F811
    f = news.get("/news/facets").json()
    assert f["total"] == sum(y["count"] for y in f["years"]) > 0
    for kind in ("country", "region", "place", "organisation", "category"):
        key, n = next(iter(f[kind].items()))
        assert news.get("/news/articles", params={kind: key}).json()["total"] == n, (kind, key)
    assert {"value": 7, "count": 1} in news.get("/news/calendar", params={"year": 1969}).json()["items"]
    assert news.get("/news/calendar", params={"year": 1969, "month": 7}).json()["items"]
    got = news.get("/news/articles", params={"ids": "apollo-11,nope,sputnik-1"}).json()["items"]
    assert {x["id"] for x in got} == {"apollo-11", "sputnik-1"}
    near = news.get("/news/articles/apollo-11/related").json()["items"]
    assert near and "apollo-11" not in [x["id"] for x in near]
    assert news.get("/news/articles/nope/related").status_code == 404


def test_index_missing_fills_old_rows(news):  # noqa: F811
    with db() as s:
        s.execute(update(Article).where(Article.slug == "apollo-11").values(search_text=None, sort_at=None))
        s.commit()
        assert index_missing(s) == 1 and index_missing(s) == 0
        assert "apollo" in s.scalar(select(Article.search_text).where(Article.slug == "apollo-11"))


# ---- words, ranking and typing mistakes -------------------------------------------------------


def found(news, q, **p):  # noqa: F811
    return news.get("/news/search", params={"q": q, "limit": 100, **p}).json()


def test_words_are_matched_whole(news):  # noqa: F811
    send(
        news,
        item(url="https://x.example/a", title="Quantum computing record", summary="The warmest lab in Ukraine."),
        item(url="https://x.example/b", title="Romania opens a bridge"),
    )
    for q in ("putin", "war ukraine lab", "oman", "kraine"):
        assert found(news, q)["match"] != "exact", q
    assert found(news, "computing")["items"][0]["headline"] == "Quantum computing record"
    # One word written as two still finds it.
    assert "Quantum computing record" in titles(news.get("/news/search", params={"q": "quan tum computing"}))
    # Not every technology story is about AI, though their category is "Technology, AI & Innovation".
    for s in found(news, "AI")["items"]:
        assert "falcon" not in s["id"] and s["id"] not in ("udhr", "apollo-11")


def test_forms_of_a_word_and_small_words(news):  # noqa: F811
    send(news, item(url="https://x.example/a", title="Zedland holds elections"), item(url="https://x.example/b", title="WHO lands vaccines in Zedland"))
    assert titles(news.get("/news/search", params={"q": "zedland election"})) == ["Zedland holds elections"]
    assert titles(news.get("/news/search", params={"q": "zedland vaccine landing"})) == ["WHO lands vaccines in Zedland"]
    assert titles(news.get("/news/search", params={"q": "zedland WHO"})) == ["WHO lands vaccines in Zedland"]


def test_unspaced_languages_are_still_found(news):  # noqa: F811
    send(news, item(url="https://x.example/a", title="東京で大きな地震"))
    assert titles(news.get("/news/search", params={"q": "地震"})) == ["東京で大きな地震"]


def test_ranking(news):  # noqa: F811
    at = {"d": "2024-01-01", "c": "2023-01-01", "b": "2022-01-01", "a": "2021-01-01", "e": "2020-01-01"}
    send(
        news,
        item(url="https://x.example/d", title="Elsewhere", summary="Zed river flood named once.", publishedAt=f"{at['d']}T00:00:00Z"),
        item(url="https://x.example/c", title="Zed in trouble", topics=["River flood"], publishedAt=f"{at['c']}T00:00:00Z"),
        item(url="https://x.example/b", title="Flood of the river Zed", publishedAt=f"{at['b']}T00:00:00Z"),
        item(url="https://x.example/a", title="New Zed river flood", publishedAt=f"{at['a']}T00:00:00Z"),
        item(url="https://x.example/e", title="Old Zed river flood", publishedAt=f"{at['e']}T00:00:00Z"),
    )
    assert titles(news.get("/news/search", params={"q": "zed river flood"})) == [
        "New Zed river flood", "Old Zed river flood", "Flood of the river Zed", "Zed in trouble", "Elsewhere",
    ]


def test_everyday_country_names(news):  # noqa: F811
    send(news, item(url="https://x.example/a", title="Zed votes", countries=["UK"]), item(url="https://x.example/b", title="Zed talks", countries=["Turkey"]))
    assert [s["countries"] for s in found(news, "zed UK")["items"]] == [["GB"]]
    assert [s["countries"] for s in found(news, "zed britain")["items"]] == [["GB"]]
    assert [s["countries"] for s in found(news, "zed turkey")["items"]] == [["TR"]]
    assert all("GB" in s["countries"] for s in found(news, "zed", country="UK")["items"])


def test_prefix_is_only_for_the_word_being_typed(news):  # noqa: F811
    assert "apollo-11" in [s["id"] for s in found(news, "apol", prefix=True)["items"]]
    assert found(news, "apol")["total"] == 0
    assert found(news, "apol moon", prefix=True)["match"] == "closest"


def test_typing_mistakes_get_a_suggestion(news):  # noqa: F811
    r = found(news, "tsunmai")
    assert r["match"] == "none" and r["items"] == [] and r["corrections"] == {"tsunmai": "tsunami"}
    assert found(news, "chandrayan")["corrections"] == {"chandrayan": "chandrayaan"}
    r = found(news, "climate chnage")
    assert r["match"] == "closest" and r["corrections"] == {"chnage": "change"}
    # Nothing is suggested for a right word, a nonsense one, or when the corrected search finds nothing.
    assert found(news, "tsunami")["corrections"] == {} and found(news, "qwertyuiop")["corrections"] == {}
    assert found(news, "tsunmai", country="NO")["corrections"] == {}


def test_search_syntax_is_only_text(news):  # noqa: F811
    for q in ["'", "a' & 'b", "!!", "\\", "x:*", "<->", "(", "' | 'a", "%", "\x00a"]:
        assert news.get("/news/search", params={"q": q}).status_code == 200, q
        assert news.get("/news/articles", params={"q": q}).status_code == 200, q


# ---- duplicates and discovery ----------------------------------------------------------------


def test_page_already_behind_a_curated_story_is_a_duplicate(news):  # noqa: F811
    story = next(
        s for s in news.get("/news/articles", params={"origin": "curated", "limit": 100}).json()["items"] if any(x["role"] != "background" for x in s["sources"])
    )
    url = next(x["url"] for x in story["sources"] if x["role"] != "background")
    sep = "&" if "?" in url else "?"
    got = send(news, item(url=f"{url}{sep}utm_source=n8n"))
    assert got[0]["status"] == "duplicate"


def test_discovery_off_by_default(news, mailer):  # noqa: F811
    assert news.post("/news/discovery", json={"query": {"q": "x"}}).status_code == 401
    sign_in(news, mailer)
    assert news.post("/news/discovery", json={"query": {"q": "x"}}).status_code == 503
    assert news.get("/ingest/discovery").status_code in (401, 403)
    assert news.get("/ingest/discovery", headers=AUTH).json()["items"] == []


def test_discovery_round_trip(news, mailer, monkeypatch):  # noqa: F811
    monkeypatch.setattr(get_settings(), "wp_discovery_enabled", True)
    sign_in(news, mailer)
    params = {"q": "Qwerty Dam opening", "from": "1975-01-01", "to": "1975-12-31"}
    found = news.get("/news/search", params=params).json()
    assert found["match"] == "none" and found["discovery"]["available"] and "request" not in found["discovery"]
    query = found["discovery"]["query"]
    req = news.post("/news/discovery", json={"query": query}).json()
    assert req["status"] == "waiting"
    again = {**query, "q": query["q"].lower()}
    assert news.post("/news/discovery", json={"query": again}).json()["id"] == req["id"]
    assert news.post("/news/discovery", json={"query": {}}).status_code == 422
    assert news.post("/news/discovery", json={"query": {"q": "x", "who": "me"}}).status_code == 422

    waiting = news.get("/ingest/discovery", headers=AUTH).json()["items"]
    assert [(w["id"], w["query"]) for w in waiting] == [(req["id"], query)]
    assert news.post(f"/ingest/discovery/{req['id']}", json={"status": "running"}).status_code in (401, 403)
    assert news.post(f"/ingest/discovery/{req['id']}", json={"status": "running"}, headers=AUTH).json()["status"] == "running"
    old = item(url="https://x.example/dam", title="Qwerty Dam opening", publishedAt="1975-05-05T00:00:00Z")
    assert [x["status"] for x in send(news, old, old, discoveryId=req["id"])] == ["created", "duplicate"]
    news.post(f"/ingest/discovery/{req['id']}", json={"status": "done"}, headers=AUTH)

    r = news.get("/news/search", params=params).json()
    assert r["match"] == "exact" and r["discovery"]["request"]["status"] == "done"
    assert [x["discoveryId"] for x in r["items"]] == [req["id"]]
    assert news.get("/news/latest").json()["total"] == 0  # old news never reaches the default feed
    bad = news.post("/ingest/articles", json={"workflow": "t", "discoveryId": 999, "articles": []}, headers=AUTH)
    assert bad.status_code == 422


def test_failed_discovery_can_be_tried_again(news, mailer, monkeypatch):  # noqa: F811
    monkeypatch.setattr(get_settings(), "wp_discovery_enabled", True)
    sign_in(news, mailer)
    req = news.post("/news/discovery", json={"query": {"q": "x"}}).json()
    news.post(f"/ingest/discovery/{req['id']}", json={"status": "failed", "message": "No publisher answered."}, headers=AUTH)
    assert news.get(f"/news/discovery/{req['id']}").json()["message"] == "No publisher answered."
    retried = news.post("/news/discovery", json={"query": {"q": "x"}}).json()
    assert retried["id"] == req["id"] and retried["status"] == "waiting" and retried["message"] is None
    assert news.get("/news/discovery/999").status_code == 404
