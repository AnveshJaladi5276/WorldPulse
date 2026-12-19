"""Historical discovery: searches the archive could not answer.

World Pulse does not look for old news outside its own archive itself. That is the job of a future
n8n workflow (not built yet). This module only keeps the list of what is missing, for it to pick up.
"""

import hashlib
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import Settings
from .news_models import DiscoveryRequest

NOT_CONNECTED = "World Pulse has no stored story that matches, and searching publishers for older news isn't connected yet."
CONNECTED = "World Pulse has no stored story that matches. It can ask publishers for older news."


def key_of(query: dict) -> str:
    folded = {k: v.lower() if isinstance(v, str) else v for k, v in query.items()}
    return hashlib.sha256(json.dumps(folded, sort_keys=True).encode()).hexdigest()


def find(db: Session, query: dict) -> DiscoveryRequest | None:
    return db.scalar(select(DiscoveryRequest).where(DiscoveryRequest.key == key_of(query)))


def to_json(r: DiscoveryRequest) -> dict:
    return {
        "id": r.id, "query": r.query, "status": r.status, "message": r.message,
        "createdAt": r.created_at.isoformat(), "updatedAt": r.updated_at.isoformat(),
    }


def describe(db: Session, settings: Settings, query: dict, *, needed: bool) -> dict:
    """What a search response says about discovery: needed, possible now, and any request already made."""
    out: dict = {"needed": needed, "available": settings.wp_discovery_enabled}
    if needed:
        out["message"] = CONNECTED if settings.wp_discovery_enabled else NOT_CONNECTED
        out["query"] = query
    if settings.wp_discovery_enabled and query and (r := find(db, query)):
        out["request"] = to_json(r)
    return out
