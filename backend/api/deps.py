"""Shared request dependencies."""
from __future__ import annotations

import sqlite3
from typing import Optional

from fastapi import Cookie, Depends, HTTPException

from modules import auth
from modules.db import connect

SESSION_COOKIE = "riq_session"


def current_user(riq_session: Optional[str] = Cookie(None)) -> sqlite3.Row:
    """The signed-in user, or 401. The returned row is detached from its connection."""
    with connect() as conn:
        user = auth.user_for_token(conn, riq_session)
    if user is None:
        raise HTTPException(401, "Please sign in.")
    return user


CurrentUser = Depends(current_user)
