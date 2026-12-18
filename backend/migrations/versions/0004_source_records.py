"""source records: roles, original headline and date, verification, publisher types

Additive only. New columns on article_links (role, source_type, headline, author, published date,
verification, checked_on, check_method) and on sources (publisher_type, country_code), plus a
unique (article_id, url) so one article never lists the same link twice.

Backfill, without inventing anything:
- every reference link and every Wikipedia link becomes role "background", type "reference";
- all other links keep role "primary" (the default) and verification "unverified" (the default);
- an ingested article's own link takes the headline, author and day the publisher's feed gave,
  still unverified.
No headline, author or date is filled in for the curated links: those come only from reading the page.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-17 19:56:12.858829

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0004'
down_revision: Union[str, Sequence[str], None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('article_links', sa.Column('role', sa.String(length=16), server_default='primary', nullable=False))
    op.add_column('article_links', sa.Column('source_type', sa.String(length=24), nullable=True))
    op.add_column('article_links', sa.Column('headline', sa.String(length=300), nullable=True))
    op.add_column('article_links', sa.Column('author', sa.String(length=200), nullable=True))
    op.add_column('article_links', sa.Column('published_value', sa.String(length=10), nullable=True))
    op.add_column('article_links', sa.Column('published_precision', sa.String(length=5), nullable=True))
    op.add_column('article_links', sa.Column('verification', sa.String(length=16), server_default='unverified', nullable=False))
    op.add_column('article_links', sa.Column('checked_on', sa.Date(), nullable=True))
    op.add_column('article_links', sa.Column('check_method', sa.String(length=16), nullable=True))
    op.create_unique_constraint('article_links_article_url_key', 'article_links', ['article_id', 'url'])
    op.create_index(op.f('ix_article_links_source_id'), 'article_links', ['source_id'], unique=False)
    op.create_index(op.f('ix_article_links_verification'), 'article_links', ['verification'], unique=False)
    op.add_column('sources', sa.Column('publisher_type', sa.String(length=24), nullable=True))
    op.add_column('sources', sa.Column('country_code', sa.String(length=8), nullable=True))
    op.create_foreign_key('sources_country_code_fkey', 'sources', 'countries', ['country_code'], ['code'])

    op.execute(
        "UPDATE article_links SET role = 'background', source_type = 'reference' "
        "WHERE kind = 'reference' OR url ~* '^https?://([a-z0-9-]+\\.)*wikipedia\\.org(/|$)'"
    )
    op.execute("UPDATE sources SET publisher_type = 'reference' WHERE kind = 'reference'")
    op.execute(
        "UPDATE article_links l SET headline = left(a.headline, 300), author = a.author, "
        "published_value = to_char(a.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), published_precision = 'day' "
        "FROM articles a WHERE l.article_id = a.id AND a.origin = 'ingested' AND l.url = a.canonical_url "
        "AND l.role <> 'background' AND a.published_at IS NOT NULL"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('sources_country_code_fkey', 'sources', type_='foreignkey')
    op.drop_column('sources', 'country_code')
    op.drop_column('sources', 'publisher_type')
    op.drop_index(op.f('ix_article_links_verification'), table_name='article_links')
    op.drop_index(op.f('ix_article_links_source_id'), table_name='article_links')
    op.drop_constraint('article_links_article_url_key', 'article_links', type_='unique')
    op.drop_column('article_links', 'check_method')
    op.drop_column('article_links', 'checked_on')
    op.drop_column('article_links', 'verification')
    op.drop_column('article_links', 'published_precision')
    op.drop_column('article_links', 'published_value')
    op.drop_column('article_links', 'author')
    op.drop_column('article_links', 'headline')
    op.drop_column('article_links', 'source_type')
    op.drop_column('article_links', 'role')
