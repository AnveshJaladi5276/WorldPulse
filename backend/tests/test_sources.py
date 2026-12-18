"""Source records: migration 0004, the seed, the API fields and filters, publishers and ingestion."""

import copy
from datetime import date

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db import Base, alembic_config, get_engine
from app.news_models import Article, ArticleLink, Source
from app.news_seed import load_seed, seed_curated

from test_geography import ids, ingest
from test_news import db, item, news  # noqa: F401  (news is a fixture)


def story(client, slug: str) -> dict:
    r = client.get(f"/news/articles/{slug}")
    assert r.status_code == 200, r.text
    return r.json()


def mark_verified(slug: str, publisher: str, on: str = "2026-12-17", method: str = "browser") -> None:
    """What a real check records (the Stage 4 audit). Nothing in the app does this by itself."""
    with Session(get_engine()) as s:
        link = s.scalar(
            select(ArticleLink).join(Article, Article.id == ArticleLink.article_id).join(Source, Source.id == ArticleLink.source_id)
            .where(Article.slug == slug, Source.name == publisher)
        )
        link.verification, link.checked_on, link.check_method = "verified", date.fromisoformat(on), method
        s.commit()


# ---- migration --------------------------------------------------------------------------------


def test_migration_0004_makes_wikipedia_background_and_keeps_every_link(client):
    engine = get_engine()
    Base.metadata.drop_all(engine)
    try:
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
            command.upgrade(alembic_config(c), "0003")
            c.execute(text("insert into regions (id, name, blurb) values ('asia', 'Asia', '')"))
            c.execute(text("insert into countries (code, name, region_id) values ('IN', 'India', 'asia')"))
            c.execute(text("insert into categories (slug, name, short, description, related, position) values ('space', 'Space', 'Space', '', '[]', 0)"))
            c.execute(
                text(
                    "insert into articles (slug, headline, summary, category_slug, date_value, date_precision, date_start, date_end, topics, "
                    "image_illustrative, significance, impact, origin, created_at, canonical_url, published_at, author) values "
                    "('n-1', 'Feed title', 'S', 'space', '2026-12-15', 'day', '2026-12-15', '2026-12-15', '[]', false, 2, 2, 'ingested', now(), "
                    "'https://news.example.com/a', '2026-12-15T08:00:00Z', 'A. Writer')"
                )
            )
            c.execute(text("insert into sources (name, kind, active, created_at) values ('Wikipedia', 'reference', true, now()), ('Example News', 'publisher', true, now())"))
            c.execute(
                text(
                    "insert into article_links (article_id, source_id, url, kind, position) "
                    "select a.id, s.id, case s.kind when 'reference' then 'https://en.wikipedia.org/wiki/X' else 'https://news.example.com/a' end, s.kind, "
                    "case s.kind when 'reference' then 1 else 0 end from articles a, sources s"
                )
            )
        with engine.begin() as c:
            command.upgrade(alembic_config(c), "head")
            rows = c.execute(
                text("select kind, role, source_type, headline, author, published_value, published_precision, verification from article_links order by position")
            ).all()
            assert rows == [
                ("publisher", "primary", None, "Feed title", "A. Writer", "2026-12-15", "day", "unverified"),
                ("reference", "background", "reference", None, None, None, None, "unverified"),
            ]
            assert c.execute(text("select publisher_type from sources where name = 'Wikipedia'")).scalar() == "reference"
            assert compare_metadata(MigrationContext.configure(c, opts={"compare_type": True}), Base.metadata) == []
    finally:
        Base.metadata.drop_all(engine)
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))


# ---- seed -------------------------------------------------------------------------------------


def test_seed_files_wikipedia_as_background_and_claims_nothing_unread(news):
    with Session(get_engine()) as s:
        links = s.execute(select(ArticleLink, Source).join(Source, Source.id == ArticleLink.source_id)).all()
        assert len(links) == sum(len(st["sources"]) for st in load_seed()["stories"])
        for link, src in links:
            if src.name == "Wikipedia":
                assert (link.role, link.source_type, link.verification) == ("background", "reference", "unverified")
            if link.verification == "verified":
                # Read on a recorded day, with the headline as printed.
                assert link.checked_on and link.check_method in ("http", "browser") and link.headline
            else:
                # Nothing about an unread page is filled in.
                assert (link.headline, link.author, link.published_value, link.checked_on) == (None, None, None, None)
        nasa = s.scalar(select(Source).where(Source.name == "NASA"))
        assert (nasa.publisher_type, nasa.country_code, nasa.homepage) == ("public-body", "US", "https://www.nasa.gov")
        assert s.scalar(select(Source).where(Source.name == "Wikipedia")).publisher_type == "reference"


def test_seed_rejects_a_verified_source_without_a_recorded_check(news):
    data = copy.deepcopy(load_seed())
    link = data["stories"][0]["sources"][0]
    link["verification"] = "verified"
    link.pop("checked", None)
    with Session(get_engine()) as s, pytest.raises(ValueError, match="needs the date and method"):
        seed_curated(s, data)


# ---- API --------------------------------------------------------------------------------------


def test_story_sources_have_roles_and_status(news):
    # An unaudited story, made here so that the audit's progress never changes this test.
    data = copy.deepcopy(load_seed())
    next(st for st in data["stories"] if st["id"] == "higgs-announcement")["sources"] = [
        {"publisher": "Wikipedia", "url": "https://en.wikipedia.org/wiki/Higgs_boson", "kind": "reference", "sourceType": "reference"},
        {"publisher": "CERN", "url": "https://home.cern/science/physics/higgs-boson", "kind": "official"},
    ]
    with Session(get_engine()) as db_session:
        seed_curated(db_session, data)
    s = story(news, "higgs-announcement")
    assert s["sources"] == [
        {"publisher": "Wikipedia", "url": "https://en.wikipedia.org/wiki/Higgs_boson", "kind": "reference",
         "role": "background", "verification": "unverified", "publisherType": "reference", "sourceType": "reference"},
        {"publisher": "CERN", "url": "https://home.cern/science/physics/higgs-boson", "kind": "official",
         "role": "primary", "verification": "unverified", "publisherType": "research"},
    ]
    assert s["sourceStatus"] == "needs-verification"
    for st in load_seed()["stories"]:
        if all(l["publisher"] == "Wikipedia" for l in st["sources"]):
            assert story(news, st["id"])["sourceStatus"] == "needs-verification"

    # An audited story: the read report, with its headline and date as printed, and the check.
    nato = story(news, "nato-hague-2025")
    assert nato["sourceStatus"] == "verified"
    assert nato["sources"][0] | {} == {
        "publisher": "NATO", "url": "https://www.nato.int/en/about-us/official-texts-and-resources/official-texts/2025/06/25/the-hague-summit-declaration",
        "kind": "official", "publisherType": "intergovernmental", "role": "primary", "sourceType": "official-document",
        "headline": "The Hague Summit Declaration", "published": {"value": "2025-06-25", "precision": "day"},
        "verification": "verified", "checked": {"on": "2026-12-17", "method": "http"},
    }
    assert nato["sources"][-1]["publisher"] == "Wikipedia" and nato["sources"][-1]["role"] == "background"

    mark_verified("higgs-announcement", "CERN")
    s = story(news, "higgs-announcement")
    assert s["sources"][1]["checked"] == {"on": "2026-12-17", "method": "browser"}
    assert s["sourceStatus"] == "verified"


def test_publisher_and_verification_filters(news):
    assert set(ids(news, publisher="NASA")) == {"webb-launch", "webb-first-images", "apollo-11", "crew-dragon-demo2"}
    assert set(ids(news, publisher="nasa")) == {"webb-launch", "webb-first-images", "apollo-11", "crew-dragon-demo2"}
    assert ids(news, publisher="Nobody") == []
    audited = {st["id"] for st in load_seed()["stories"] if any(l.get("verification") == "verified" for l in st["sources"])}
    assert set(ids(news, verification="verified")) == audited
    assert len(ids(news, verification="needs-verification")) == 70 - len(audited)

    mark_verified("apollo-11", "NASA")
    assert set(ids(news, verification="verified")) == audited | {"apollo-11"}
    assert ids(news, verification="partly-verified") == []
    assert ids(news, verification="verified", publisher="NASA", q="Moon") == ["apollo-11"]
    assert news.get("/news/articles", params={"verification": "maybe"}).status_code == 422


def test_publishers_lists_types_and_counts(news):
    r = news.get("/news/publishers")
    assert r.status_code == 200
    by = {p["name"]: p for p in r.json()}
    assert by["NASA"] == {"name": "NASA", "type": "public-body", "homepage": "https://www.nasa.gov", "country": "US", "stories": 4, "background": 2}
    assert by["Wikipedia"]["stories"] == 0 and by["Wikipedia"]["background"] == 69
    assert r.json()[-1]["name"] == "Wikipedia"  # original sources come first


# ---- ingestion --------------------------------------------------------------------------------


def test_ingest_stores_extra_sources_and_never_verifies(news):
    res = ingest(
        news,
        item(
            url="https://news.example.com/2026/12/16/summit",
            sourceType="news-report",
            source={"name": "Example Wire", "homepage": "https://news.example.com", "type": "news-agency"},
            verification="verified",  # ignored: a submission cannot verify anything
            links=[
                {"url": "https://gov.example.org/statement.pdf", "publisher": {"name": "Example Ministry", "type": "public-body"},
                 "role": "primary", "sourceType": "statement", "headline": "Joint <b>statement</b>", "published": "2026-12"},
                {"url": "https://en.wikipedia.org/wiki/Summit", "publisher": {"name": "Wikipedia"}, "role": "primary"},
                {"url": "https://news.example.com/2026/12/16/summit#top", "publisher": {"name": "Example Wire"}},  # same link again
            ],
        ),
    )
    assert res[0]["status"] == "created", res
    s = story(news, res[0]["id"])
    assert [(l["publisher"], l["role"], l.get("sourceType"), l.get("headline"), l.get("published"), l["verification"]) for l in s["sources"]] == [
        ("Example Wire", "primary", "news-report", s["headline"], {"value": "2026-12-15", "precision": "day"}, "unverified"),
        ("Example Ministry", "primary", "statement", "Joint statement", {"value": "2026-12", "precision": "month"}, "unverified"),
        ("Wikipedia", "background", "reference", None, None, "unverified"),
    ]
    assert s["sources"][0]["publisherType"] == "news-agency"
    assert s["sourceStatus"] == "needs-verification"
    # The curated publisher keeps its own type.
    ingest(news, item(url="https://www.nasa.gov/news/x", source={"name": "NASA", "type": "company"}))
    assert {p["name"]: p for p in news.get("/news/publishers").json()}["NASA"]["type"] == "public-body"


def test_ingest_wikipedia_as_the_article_link_is_background(news):
    res = ingest(news, item(url="https://en.wikipedia.org/wiki/Something", source={"name": "Wikipedia"}))
    s = story(news, res[0]["id"])
    assert (s["sources"][0]["role"], s["sources"][0]["kind"], s["sourceStatus"]) == ("background", "reference", "needs-verification")


@pytest.mark.parametrize(
    ("extra", "reason"),
    [
        ({"links": [{"url": "ftp://x.example/a", "publisher": {"name": "X"}}]}, "links[0]: url must be an http(s) link"),
        ({"links": [{"url": "https://x.example/a", "publisher": {"name": "X"}, "published": "2026-02-30"}]}, "published"),
        ({"links": [{"url": "https://x.example/a", "publisher": {"name": "X"}, "role": "original"}]}, "role"),
        ({"sourceType": "rumour"}, "sourceType"),
        ({"source": {"name": "X", "type": "blog"}}, "type"),
    ],
)
def test_ingest_rejects_bad_source_fields(news, extra, reason):
    res = ingest(news, item(**extra))
    assert res[0]["status"] == "rejected" and reason in res[0]["reason"], res
