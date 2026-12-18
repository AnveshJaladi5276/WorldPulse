"""Geography: migration 0003, the seed, regions/countries/places/organisations, filters and ingestion."""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db import Base, alembic_config, get_engine
from app.news_models import Article, ArticlePlace, Country, Organisation, Place, Region
from app.news_seed import seed_curated

from test_news import AUTH, db, item, news  # noqa: F401  (news is a fixture)


def ids(client, **params) -> list[str]:
    r = client.get("/news/articles", params={"limit": 500, **params})
    assert r.status_code == 200, r.text
    return [i["id"] for i in r.json()["items"]]


def ingest(client, *items):
    r = client.post("/ingest/articles", headers=AUTH, json={"workflow": "test", "articles": list(items)})
    assert r.status_code == 200, r.text
    return r.json()["results"]


# ---- migration --------------------------------------------------------------------------------


def test_migration_0003_keeps_existing_regions_countries_and_articles(client):
    """A database at 0002 with data upgrades in place; nothing is lost, and the seed fills the rest."""
    engine = get_engine()
    Base.metadata.drop_all(engine)
    try:
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
            command.upgrade(alembic_config(c), "0002")
            c.execute(text("insert into regions (id, name, blurb) values ('asia', 'Asia', 'Old blurb')"))
            c.execute(text("insert into countries (code, name, region_id) values ('IN', 'India', 'asia')"))
            c.execute(text("insert into categories (slug, name, short, description, related, position) values ('space', 'Space', 'Space', '', '[]', 0)"))
            c.execute(
                text(
                    "insert into articles (slug, headline, summary, category_slug, date_value, date_precision, date_start, date_end, topics, "
                    "image_illustrative, significance, impact, origin, created_at) values ('old-1', 'H', 'S', 'space', '2020', 'year', "
                    "'2020-01-01', '2020-12-31', '[]', false, 2, 2, 'ingested', now())"
                )
            )
            c.execute(text("insert into article_countries (article_id, country_code, position) select id, 'IN', 0 from articles"))
        with engine.begin() as c:
            command.upgrade(alembic_config(c), "head")
            assert c.execute(text("select id, kind, parent_id from regions")).all() == [("asia", "continent", None)]
            assert c.execute(text("select code, name, region_id, subregion_id, aliases::text from countries")).all() == [("IN", "India", "asia", None, "[]")]
            assert c.execute(text("select count(*) from article_countries")).scalar() == 1
            assert c.execute(text("select count(*) from places")).scalar() == 0
            assert compare_metadata(MigrationContext.configure(c, opts={"compare_type": True}), Base.metadata) == []
        with Session(engine) as s:
            seed_curated(s)
            assert s.get(Region, "southern-asia").parent_id == "asia"
            india = s.get(Country, "IN")
            assert (india.name, india.subregion_id, india.alpha3) == ("India", "southern-asia", "IND")
            assert s.scalar(select(Article.slug).where(Article.slug == "old-1")) == "old-1"
        assert "old-1" in ids(client, region="southern-asia")
    finally:
        Base.metadata.drop_all(engine)
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
        Base.metadata.create_all(engine)


# ---- seed and taxonomy ------------------------------------------------------------------------


def test_seed_loads_every_country_place_and_organisation(news):
    with db() as s:
        assert s.scalar(select(Country).where(Country.code == "TW")).subregion_id == "eastern-asia"
        assert s.get(Country, "AQ").region_id == "antarctica"
        assert s.get(Country, "SU").kind == "historical" and s.get(Country, "SU").independent is None
        la = s.get(Place, "los-angeles")
        assert (la.kind, la.country_code, la.parent_id) == ("city", "US", "california")
        assert s.get(Place, "california").iso_code == "US-CA" and s.get(Place, "california").lat is None  # no guessed coordinates
        assert s.get(Organisation, "who").acronym == "WHO"
        # Re-seeding is idempotent.
        before = (s.query(Place).count(), s.query(Organisation).count(), s.query(ArticlePlace).count())
        seed_curated(s)
        assert (s.query(Place).count(), s.query(Organisation).count(), s.query(ArticlePlace).count()) == before


def test_taxonomy_lists_places_and_organisations(news):
    t = news.get("/news/taxonomy").json()
    places = {p["id"]: p for p in t["places"]}
    assert places["cannes"] == {
        "id": "cannes", "name": "Cannes", "kind": "city", "country": "FR", "parent": "provence-alpes-cote-dazur",
        "lat": 43.5528, "lon": 7.0174, "origin": "curated",
    }
    order = [p["id"] for p in t["places"]]
    assert order.index("provence-alpes-cote-dazur") < order.index("cannes")  # parents first
    assert any(o["id"] == "nato" and o["acronym"] == "NATO" for o in t["organisations"])


def test_story_lists_its_places_and_organisations(news):
    s = news.get("/news/articles/who-covid-emergency-ends").json()
    assert s["places"] == ["geneva"] and s["organisations"] == ["who"]
    s = news.get("/news/articles/thai-election-2019").json()
    assert s["places"] == [] and s["organisations"] == []  # nothing invented


# ---- filters ----------------------------------------------------------------------------------


def test_region_country_place_and_organisation_filters(news):
    assert set(ids(news, region="western-africa")) == {"africa-wild-polio-free", "ebola-pheic"}
    assert set(ids(news, region="africa")) >= {"mandela-released", "arab-spring-tunisia", "ebola-pheic"}
    # Countries by alpha-2 (any case), alpha-3 or name.
    assert ids(news, country="ht") == ids(news, country="HTI") == ids(news, country="Haiti") == ["haiti-earthquake-2010"]
    # A state finds the stories at the places inside it.
    assert set(ids(news, place="california")) == {"chatgpt-release", "ports-backlog-2021"}
    assert "sts-1" in ids(news, place="florida")
    assert ids(news, place="cannes") == ["cannes-2025-panahi"]
    assert set(ids(news, organisation="WHO")) == {"who-covid-emergency-ends", "africa-wild-polio-free", "covid-pandemic", "ebola-pheic"}
    assert ids(news, organisation="who") == ids(news, organisation="World Health Organization")
    # Combined filters.
    assert ids(news, region="europe", organisation="cern", **{"from": "2010-01-01"}) == ["higgs-announcement"]
    # Supported, but no stories: an honest empty result; unknown values match nothing.
    assert ids(news, country="KE") == []
    assert ids(news, region="antarctica") == []
    for bad in ({"country": "ZZ"}, {"place": "atlantis"}, {"organisation": "nope"}, {"region": "nowhere"}):
        assert ids(news, **bad) == []


def test_text_search_finds_places_their_parents_and_organisations(news):
    assert set(ids(news, q="California")) >= {"chatgpt-release", "ports-backlog-2021"}
    assert "nato-hague-2025" in ids(news, q="Zuid-Holland")
    assert "g20-hamburg-2017" in ids(news, q="G20")


# ---- ingestion --------------------------------------------------------------------------------


def test_ingestion_resolves_countries_places_and_organisations(news):
    res = ingest(
        news,
        item(url="https://x.example/geo-1", countries=["FRA", "United States"], places=["cannes"], organisations=["unesco", "Group of Seven"]),
        item(
            url="https://x.example/geo-2", countries=["fr"],
            places=[{"name": "Lyon", "country": "FR", "aliases": ["Lyons"]}], organisations=[{"name": "Example Alliance", "acronym": "EXA"}],
        ),
        # The same new place and organisation again (by alias / acronym): matched, not registered twice.
        item(url="https://x.example/geo-3", countries=["FR"], places=[{"name": "Lyons", "country": "France"}], organisations=["exa"]),
    )
    assert [r["status"] for r in res] == ["created", "created", "created"]
    assert "registered" not in res[0]
    assert res[1]["registered"] == {"places": ["fr-lyon"], "organisations": ["exa"]}
    assert "registered" not in res[2]
    one = news.get(f"/news/articles/{res[0]['id']}").json()
    assert one["countries"] == ["FR", "US"] and one["places"] == ["cannes"] and one["organisations"] == ["unesco", "g7"]
    three = news.get(f"/news/articles/{res[2]['id']}").json()
    assert three["places"] == ["fr-lyon"] and three["organisations"] == ["exa"]
    with db() as s:
        lyon = s.get(Place, "fr-lyon")
        assert (lyon.origin, lyon.kind, lyon.lat, lyon.lon) == ("ingested", "city", None, None)  # no coordinates unless given
    assert set(ids(news, place="fr-lyon")) == {res[1]["id"], res[2]["id"]}
    # The new place is served by the taxonomy, so the dashboard can filter by it.
    assert any(p["id"] == "fr-lyon" and p["origin"] == "ingested" for p in news.get("/news/taxonomy").json()["places"])


def test_ingestion_rejects_geography_it_cannot_place(news):
    res = ingest(
        news,
        item(url="https://x.example/bad-1", countries=["Narnia"]),
        item(url="https://x.example/bad-2", countries=["FR"], places=["atlantis"]),
        item(url="https://x.example/bad-3", countries=["FR"], places=["los-angeles"]),  # not in the article's countries
        item(url="https://x.example/bad-4", countries=["FR"], places=[{"name": "Lyon", "country": "DE"}]),
        item(url="https://x.example/bad-5", countries=["FR"], places=[{"name": "Lyon", "country": "FR", "lat": 45.7}]),
        item(url="https://x.example/bad-6", countries=["FR"], places=[{"name": "Lyon", "country": "FR", "parent": "california"}]),
        item(url="https://x.example/bad-7", countries=["FR"], organisations=["Unknown Body"]),
    )
    assert [r["status"] for r in res] == ["rejected"] * 7
    reasons = [r["reason"] for r in res]
    assert "unknown country 'Narnia'" in reasons[0]
    assert "unknown place 'atlantis'" in reasons[1]
    assert "not one of the article's countries" in reasons[2] and "not one of the article's countries" in reasons[3]
    assert "lat and lon" in reasons[4]
    assert "parent 'california'" in reasons[5]
    assert "unknown organisation 'Unknown Body'" in reasons[6]
    with db() as s:
        assert s.get(Place, "fr-lyon") is None  # nothing registered by a rejected item
