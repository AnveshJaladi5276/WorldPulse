"""word search: a full-text vector per article and the list of words the stories use

Additive only; no story is changed or removed.
- articles.search_vector (filled by the API at its next start) and its index: whole words and their
  English forms, marked with where they come from, so results can be ranked;
- search_words: the words found in stories, to suggest a correction for a misspelt one.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0006'
down_revision: Union[str, Sequence[str], None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('articles', sa.Column('search_vector', postgresql.TSVECTOR(), nullable=True))
    op.create_index('ix_articles_search_vector', 'articles', ['search_vector'], unique=False, postgresql_using='gin')
    op.create_table('search_words', sa.Column('word', sa.String(length=40), nullable=False), sa.PrimaryKeyConstraint('word'))
    op.create_index('ix_search_words_word', 'search_words', ['word'], unique=False, postgresql_using='gin', postgresql_ops={'word': 'gin_trgm_ops'})


def downgrade() -> None:
    op.drop_index('ix_search_words_word', table_name='search_words')
    op.drop_table('search_words')
    op.drop_index('ix_articles_search_vector', table_name='articles')
    op.drop_column('articles', 'search_vector')
