"""Geography as stored in the database: regions (continents and subregions), countries, places and
international organisations, with the lookups the news API and ingestion need.

Everything is data, so a country alias, a place or an organisation added to the database works
everywhere without a code change.
"""

import re
import unicodedata
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from .news_models import Country, Organisation, Place, Region


def fold(text: str) -> str:
    """Lower case, accents removed, punctuation dropped, spaces collapsed: for matching names."""
    t = unicodedata.normalize("NFD", text.lower())
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", re.sub(r"[.,'’]", "", t)).strip()


def kebab(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", fold(text)).strip("-")


@dataclass
class Geo:
    region_parent: dict[str, str | None]
    country_key: dict[str, str]  # folded code / alpha-3 / name / alias → code
    place_parent: dict[str, str | None]
    place_country: dict[str, str]
    org_key: dict[str, str]  # folded id / acronym / name / alias → id
    place_children: dict[str, list[str]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        for pid, parent in self.place_parent.items():
            if parent:
                self.place_children.setdefault(parent, []).append(pid)

    def country(self, text: str) -> str | None:
        """A country code from an alpha-2 or alpha-3 code, a name or an alias (any case)."""
        return self.country_key.get(fold(text))

    def region_exists(self, rid: str) -> bool:
        return rid in self.region_parent

    def place_and_below(self, pid: str) -> set[str]:
        """A place and every place inside it (a state and its cities)."""
        out, todo = set(), [pid]
        while todo and len(out) < 10_000:
            p = todo.pop()
            if p in out:
                continue
            out.add(p)
            todo.extend(self.place_children.get(p, []))
        return out

    def organisation(self, text: str) -> str | None:
        return self.org_key.get(fold(text))


def load(db: Session) -> Geo:
    country_key: dict[str, str] = {}
    for c in db.scalars(select(Country)):
        for k in [c.code, c.alpha3, c.name, *(c.aliases or [])]:
            if k:
                country_key.setdefault(fold(k), c.code)
    org_key: dict[str, str] = {}
    for o in db.scalars(select(Organisation)):
        for k in [o.id, o.acronym, o.name, *(o.aliases or [])]:
            if k:
                org_key.setdefault(fold(k), o.id)
    places = list(db.execute(select(Place.id, Place.parent_id, Place.country_code)))
    return Geo(
        region_parent={r.id: r.parent_id for r in db.scalars(select(Region))},
        country_key=country_key,
        place_parent={p.id: p.parent_id for p in places},
        place_country={p.id: p.country_code for p in places},
        org_key=org_key,
    )
