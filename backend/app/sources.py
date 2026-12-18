"""
Source rules shared by the seed, the news API and ingestion.

- Wikipedia (and any reference link) is background reading, never an original source.
- Headline, author and publication date are stored only as printed on the page.
- `verified` needs a recorded check (date and method). Ingestion can never set it.
"""

import re

from .news_models import ArticleLink

ROLES = ("primary", "secondary", "background")
SOURCE_TYPES = (
    "news-report", "official-page", "official-document", "press-release", "statement",
    "research-paper", "court-ruling", "data", "reference",
)
PUBLISHER_TYPES = (
    "news-agency", "newspaper", "broadcaster", "magazine", "digital-news", "public-body", "intergovernmental",
    "research", "journal", "university", "company", "sports-body", "reference", "other",
)
VERIFICATION = ("verified", "unverified", "unreachable")
STATUSES = ("verified", "partly-verified", "needs-verification")

_WIKI = re.compile(r"^https?://([a-z0-9-]+\.)*wikipedia\.org(/|$)", re.I)


def is_wikipedia(url: str) -> bool:
    return bool(_WIKI.match(url))


def role_for(url: str, kind: str, role: str | None) -> str:
    if kind == "reference" or is_wikipedia(url):
        return "background"
    return role if role in ROLES else "primary"


def link_json(link: ArticleLink, publisher: str, publisher_type: str | None) -> dict:
    out: dict = {"publisher": publisher, "url": link.url, "kind": link.kind, "role": link.role, "verification": link.verification}
    if publisher_type:
        out["publisherType"] = publisher_type
    if link.source_type:
        out["sourceType"] = link.source_type
    if link.headline:
        out["headline"] = link.headline
    if link.author:
        out["author"] = link.author
    if link.published_value:
        out["published"] = {"value": link.published_value, "precision": link.published_precision}
    if link.checked_on and link.check_method:
        out["checked"] = {"on": link.checked_on.isoformat(), "method": link.check_method}
    return out


def is_verified(link: dict) -> bool:
    return link.get("verification") == "verified" and "checked" in link


def status(links: list[dict]) -> str:
    """verified / partly-verified / needs-verification, from the original (non-background) sources."""
    originals = [l for l in links if l.get("role") != "background"]
    verified = sum(is_verified(l) for l in originals)
    if verified == 0:
        return "needs-verification"
    return "verified" if verified == len(originals) else "partly-verified"
