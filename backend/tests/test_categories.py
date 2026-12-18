"""Category tree: migration 0002, the seed, aliases, multi-category filters and ingestion."""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

from app.db import Base, alembic_config, get_engine
from app.news_models import Article, ArticleCategory, Category, CategoryAlias
from app.news_seed import seed_curated

from test_news import AUTH, db, item, news  # noqa: F401  (news is a fixture)


def ids(client, **params) -> list[str]:
    return [i["id"] for i in client.get("/news/articles", params={"limit": 500, **params}).json()["items"]]


# ---- migrations -------------------------------------------------------------------------------


def test_migrations_upgrade_an_old_database_without_losing_rows(client):
    """A database as it was before migrations (baseline) upgrades in place: rows kept, backfilled."""
    engine = get_engine()
    Base.metadata.drop_all(engine)
    try:
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
            command.upgrade(alembic_config(c), "0001")
            c.execute(text("insert into regions (id, name, blurb) values ('asia', 'Asia', '')"))
            c.execute(text("insert into categories (slug, name, short, description, related, position) values ('space', 'Space', 'Space', '', '[]', 0)"))
            c.execute(
                text(
                    "insert into articles (slug, headline, summary, category_slug, date_value, date_precision, date_start, date_end, topics, "
                    "image_illustrative, significance, impact, origin, created_at) values ('old-1', 'H', 'S', 'space', '2020', 'year', "
                    "'2020-01-01', '2020-12-31', '[]', false, 2, 2, 'ingested', now())"
                )
            )
        with engine.begin() as c:
            command.upgrade(alembic_config(c), "head")
            assert c.execute(text("select count(*) from articles")).scalar() == 1
            assert c.execute(text("select category_slug, role from article_categories")).all() == [("space", "primary")]
            # The migrated schema is exactly what the models describe.
            assert compare_metadata(MigrationContext.configure(c, opts={"compare_type": True}), Base.metadata) == []

        with Session(engine) as s:
            seed_curated(s)
            old = s.get(Category, "space")
            assert old is not None and old.active is False  # retired, not deleted
            assert s.get(CategoryAlias, "space").category_slug == "space-astronomy"
            # The seed does not rewrite rows it does not own...
            assert s.scalar(select(Article.category_slug).where(Article.slug == "old-1")) == "space"
        # ...and the API reports what the old slug means now, and finds it under the new one.
        assert client.get("/news/articles/old-1").json()["category"] == "space-astronomy"
        assert "old-1" in ids(client, category="space-astronomy")
    finally:
        Base.metadata.drop_all(engine)
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
        Base.metadata.create_all(engine)


def test_startup_on_a_fresh_database_creates_everything(client):
    engine = get_engine()
    Base.metadata.drop_all(engine)
    try:
        from app.db import init_db

        init_db(engine)
        tables = set(inspect(engine).get_table_names())
        assert {"article_categories", "category_aliases", "alembic_version"} <= tables
    finally:
        Base.metadata.drop_all(engine)
        with engine.begin() as c:
            c.execute(text("drop table if exists alembic_version"))
        Base.metadata.create_all(engine)


# ---- seed, API, filters ------------------------------------------------------------------------


def test_seed_stores_every_category_of_a_story(news):
    with db() as s:
        art = s.scalar(select(Article).where(Article.slug == "eu-ai-act"))
        rows = s.execute(select(ArticleCategory.category_slug, ArticleCategory.role).where(ArticleCategory.article_id == art.id).order_by(ArticleCategory.position)).all()
    assert rows[0] == ("technology-ai", "primary")
    assert ("law-justice", "secondary") in rows and ("technology-ai--artificial-intelligence", "sub") in rows
    story = news.get("/news/articles/eu-ai-act").json()
    assert story["category"] == "technology-ai"
    assert story["secondary"] == ["law-justice", "politics-governance"]
    assert "law-justice--regulations" in story["subcategories"]


def test_taxonomy_is_nested_and_complete(news):
    t = news.get("/news/taxonomy").json()
    by = {c["slug"]: c for c in t["categories"]}
    assert by["sports--cricket"]["parent"] == "sports"
    assert all(c.get("parent") in (None, *by) for c in t["categories"])
    assert sum("parent" not in c for c in t["categories"]) == 20


def test_filters_match_primary_secondary_sub_and_aliases(news):
    assert "eu-ai-act" in ids(news, category="law-justice")  # secondary
    assert ids(news, category="environment") == ids(news, category="climate-environment")  # alias
    assert ids(news, subcategory="sports--cricket") == ["cwc-2023-final"]
    assert ids(news, category="no-such-category") == []
    assert ids(news, category="real-estate-housing") == []  # supported, no content: honestly empty
    assert "cwc-2023-final" in ids(news, q="cricket")  # subcategory names are searchable


def test_ingestion_accepts_old_slugs_and_extra_categories(news):
    r = news.post(
        "/ingest/articles",
        json={"workflow": "t", "articles": [item(category="politics", categories=["sports--cricket", "business"]), item(url="https://x.example/2", category="nope")]},
        headers=AUTH,
    ).json()
    created, rejected = r["results"]
    assert created["status"] == "created" and rejected["status"] == "rejected" and "unknown category" in rejected["reason"]
    story = news.get(f"/news/articles/{created['id']}").json()
    assert story["category"] == "politics-governance"
    assert story["secondary"] == ["business-economy"] and story["subcategories"] == ["sports--cricket"]
