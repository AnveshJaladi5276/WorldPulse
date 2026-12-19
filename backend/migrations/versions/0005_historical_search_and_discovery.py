"""historical search: folded search text with a trigram index, sort time, event dates, discovery requests

Additive only; no story is changed or removed.
- articles.search_text (filled by the API at its next start) and a trigram index, so searching the
  whole archive stays fast;
- articles.sort_at: the publication time, or the event's last day for curated records;
- articles.event_dated: whether date_* is when the event happened (curated records) or only repeats
  the publication day (ingested reports, unless they give an event date);
- discovery_requests: searches waiting for the future n8n historical workflow, and
  articles.discovery_id for what it brought back.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.create_table(
        'discovery_requests',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('key', sa.String(length=64), nullable=False),
        sa.Column('query', sa.JSON(), nullable=False),
        sa.Column('status', sa.String(length=12), server_default='waiting', nullable=False),
        sa.Column('message', sa.String(length=300), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('key'),
    )
    op.create_index(op.f('ix_discovery_requests_status'), 'discovery_requests', ['status'], unique=False)
    op.add_column('articles', sa.Column('search_text', sa.Text(), nullable=True))
    op.add_column('articles', sa.Column('sort_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('articles', sa.Column('event_dated', sa.Boolean(), server_default=sa.true(), nullable=False))
    op.add_column('articles', sa.Column('discovery_id', sa.Integer(), nullable=True))
    op.create_foreign_key('articles_discovery_id_fkey', 'articles', 'discovery_requests', ['discovery_id'], ['id'])
    op.create_index(op.f('ix_articles_discovery_id'), 'articles', ['discovery_id'], unique=False)
    op.create_index(op.f('ix_articles_sort_at'), 'articles', ['sort_at'], unique=False)
    op.create_index(
        'ix_articles_search_text', 'articles', ['search_text'], unique=False, postgresql_using='gin', postgresql_ops={'search_text': 'gin_trgm_ops'}
    )
    op.execute("UPDATE articles SET event_dated = false WHERE origin = 'ingested'")
    op.execute("UPDATE articles SET sort_at = coalesce(published_at, date_end::timestamp AT TIME ZONE 'UTC')")


def downgrade() -> None:
    op.drop_index('ix_articles_search_text', table_name='articles')
    op.drop_index(op.f('ix_articles_sort_at'), table_name='articles')
    op.drop_index(op.f('ix_articles_discovery_id'), table_name='articles')
    op.drop_constraint('articles_discovery_id_fkey', 'articles', type_='foreignkey')
    op.drop_column('articles', 'discovery_id')
    op.drop_column('articles', 'event_dated')
    op.drop_column('articles', 'sort_at')
    op.drop_column('articles', 'search_text')
    op.drop_index(op.f('ix_discovery_requests_status'), table_name='discovery_requests')
    op.drop_table('discovery_requests')
