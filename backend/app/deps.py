"""Shared request dependencies for the news and My Pulse APIs."""

from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .db import get_db
from .models import User
from .routes_auth import _active_session

DB = Annotated[Session, Depends(get_db)]


def current_user(db: DB, wp_session: Annotated[str | None, Cookie()] = None) -> User:
    """The signed-in user, using the same session check as /auth/me."""
    found = _active_session(db, wp_session)
    if found is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not signed in.")
    return found[1]


CurrentUser = Annotated[User, Depends(current_user)]
