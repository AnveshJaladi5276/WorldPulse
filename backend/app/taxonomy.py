"""The category tree as stored in the database: categories (any depth via parent_slug) plus aliases.

Everything that needs to understand categories (the news API, ingestion) goes through here, so a
category or subcategory added to the database works everywhere without code changes.
"""

from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from .news_models import Category, CategoryAlias


@dataclass
class Taxonomy:
    parent: dict[str, str | None]
    active: dict[str, bool]
    alias: dict[str, str]
    children: dict[str, list[str]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        for slug, p in self.parent.items():
            if p:
                self.children.setdefault(p, []).append(slug)

    def resolve(self, slug: str) -> str | None:
        """The active category a slug or alias means, or None if unknown."""
        seen = 0
        while slug in self.alias and seen < 8:  # an alias may point at a retired slug that is itself aliased
            slug, seen = self.alias[slug], seen + 1
        return slug if self.active.get(slug) else None

    def root(self, slug: str) -> str:
        s, guard = slug, 0
        while self.parent.get(s) and guard < 16:
            s, guard = self.parent[s], guard + 1
        return s

    def ancestors(self, slug: str) -> list[str]:
        out, s, guard = [], slug, 0
        while self.parent.get(s) and guard < 16:
            s, guard = self.parent[s], guard + 1
            out.append(s)
        return out

    def matching(self, slug: str) -> set[str]:
        """Every stored slug a filter on `slug` should match: the category, everything below it, and
        old slugs that alias to any of those (older rows may still carry them)."""
        target = self.resolve(slug)
        if target is None:
            return set()
        out, todo = set(), [target]
        while todo:
            s = todo.pop()
            if s not in out:
                out.add(s)
                todo.extend(self.children.get(s, []))
        out |= {a for a in self.alias if self.resolve(a) in out}
        return out


def load(db: Session) -> Taxonomy:
    rows = db.execute(select(Category.slug, Category.parent_slug, Category.active)).all()
    return Taxonomy(
        parent={s: p for s, p, _ in rows},
        active={s: bool(a) for s, _, a in rows},
        alias=dict(db.execute(select(CategoryAlias.alias, CategoryAlias.category_slug)).all()),
    )
