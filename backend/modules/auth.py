"""Password hashing and server-side sessions.

- Passwords: Argon2id (argon2-cffi) with a random salt per user, compared in constant time.
- Sessions: a random token goes in an httpOnly cookie. Only its SHA-256 hash is stored, so a leaked
  database cannot be used to sign in.
"""
from __future__ import annotations

import hashlib
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from config import settings

MIN_PASSWORD = 10
_hasher = PasswordHasher()  # Argon2id with the library's current recommended parameters.


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, stored: str) -> bool:
    try:
        return _hasher.verify(stored, password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


# Verified against when the email is unknown, so response time does not reveal which emails exist.
DUMMY_HASH = hash_password("not-a-real-password")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(conn: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_iso(now),))
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (_token_hash(token), user_id, _iso(now), _iso(now + timedelta(days=settings.session_days))),
    )
    return token


def user_for_token(conn: sqlite3.Connection, token: Optional[str]) -> Optional[sqlite3.Row]:
    if not token:
        return None
    return conn.execute(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
        (_token_hash(token), _iso(_now())),
    ).fetchone()


def end_session(conn: sqlite3.Connection, token: Optional[str]) -> None:
    if token:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))


# ---------- One-time tokens (email verification and password reset) ----------
def issue_token(conn: sqlite3.Connection, user_id: int, purpose: str, ttl: timedelta) -> str:
    """Creates a single-use token. Any earlier token for the same purpose stops working."""
    token = secrets.token_urlsafe(32)
    conn.execute("DELETE FROM tokens WHERE user_id = ? AND purpose = ?", (user_id, purpose))
    conn.execute("DELETE FROM tokens WHERE expires_at < ?", (_iso(_now()),))
    conn.execute(
        "INSERT INTO tokens (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)",
        (_token_hash(token), user_id, purpose, _iso(_now() + ttl)),
    )
    return token


def consume_token(conn: sqlite3.Connection, token: str, purpose: str) -> Optional[int]:
    """Returns the user id and deletes the token, or None if it is unknown, used, expired or for another purpose."""
    row = conn.execute(
        "SELECT user_id FROM tokens WHERE token_hash = ? AND purpose = ? AND expires_at > ?",
        (_token_hash(token), purpose, _iso(_now())),
    ).fetchone()
    if row is None:
        return None
    conn.execute("DELETE FROM tokens WHERE token_hash = ?", (_token_hash(token),))
    return row["user_id"]


def end_other_sessions(conn: sqlite3.Connection, user_id: int, keep_token: Optional[str]) -> None:
    keep = _token_hash(keep_token) if keep_token else ""
    conn.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", (user_id, keep))
