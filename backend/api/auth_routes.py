"""Account endpoints: register, sign in, sign out, profile, delete account."""
from __future__ import annotations

import re
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Cookie, HTTPException, Request, Response
from pydantic import BaseModel, Field

from api.deps import SESSION_COOKIE, CurrentUser
from config import settings
from modules import auth, mailer
from modules.db import connect
from modules.ratelimit import SlidingWindow

router = APIRouter(prefix="/api/auth", tags=["auth"])
_attempts = SlidingWindow(limit=settings.auth_rate_limit)
_mail_limit = SlidingWindow(limit=5)  # emails per address and client, per 10 minutes
_EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


class Credentials(BaseModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., max_length=200)


class RegisterRequest(Credentials):
    name: str = Field(..., min_length=1, max_length=100)


class ProfileUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)


class DeleteRequest(BaseModel):
    password: str = Field(..., max_length=200)


class UserOut(BaseModel):
    name: str
    email: str
    emailVerified: bool


class EmailOnly(BaseModel):
    email: str = Field(..., max_length=254)


class TokenBody(BaseModel):
    token: str = Field(..., min_length=20, max_length=200)


class ResetBody(TokenBody):
    password: str = Field(..., max_length=200)


class ChangePassword(BaseModel):
    currentPassword: str = Field(..., max_length=200)
    newPassword: str = Field(..., max_length=200)


def _out(row: sqlite3.Row) -> dict:
    return {"name": row["name"], "email": row["email"], "emailVerified": bool(row["email_verified"])}


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE, token, max_age=settings.session_days * 86400,
        httponly=True, samesite="lax", secure=settings.cookie_secure, path="/",
    )


def _throttle(request: Request, email: str) -> None:
    host = request.client.host if request.client else "unknown"
    if not _attempts.allow(f"{host}|{email}"):
        raise HTTPException(429, "Too many attempts. Please wait a few minutes and try again.")


def _link(path: str, token: str) -> str:
    return f"{settings.public_url.rstrip('/')}/{path}?token={token}"


def _queue_verification(tasks: BackgroundTasks, conn: sqlite3.Connection, user: sqlite3.Row) -> None:
    token = auth.issue_token(conn, user["id"], "verify", timedelta(hours=settings.verify_token_hours))
    subject, body = mailer.verification_email(user["name"], _link("verify-email", token))
    tasks.add_task(mailer.send, user["email"], subject, body)


def _check_password(password: str) -> None:
    if len(password) < auth.MIN_PASSWORD:
        raise HTTPException(422, f"Use at least {auth.MIN_PASSWORD} characters for your password.")


@router.post("/register", response_model=UserOut, status_code=201)
def register(body: RegisterRequest, request: Request, response: Response, tasks: BackgroundTasks) -> dict:
    email = body.email.strip().lower()
    if not _EMAIL.match(email):
        raise HTTPException(422, "Enter a valid email address.")
    _check_password(body.password)
    _throttle(request, email)
    pw_hash = auth.hash_password(body.password)
    with connect() as conn:
        try:
            cur = conn.execute(
                "INSERT INTO users (email, name, pw_hash, created_at) VALUES (?, ?, ?, ?)",
                (email, body.name.strip(), pw_hash, datetime.now(timezone.utc).isoformat(timespec="seconds")),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(409, "An account with this email already exists. Try signing in.")
        user_id = cur.lastrowid
        token = auth.create_session(conn, user_id)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        _queue_verification(tasks, conn, row)
    _set_cookie(response, token)
    return _out(row)


@router.post("/login", response_model=UserOut)
def login(body: Credentials, request: Request, response: Response) -> dict:
    email = body.email.strip().lower()
    _throttle(request, email)
    with connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        ok = auth.verify_password(body.password, row["pw_hash"] if row else auth.DUMMY_HASH)
        if not row or not ok:
            raise HTTPException(401, "Email or password is incorrect.")
        token = auth.create_session(conn, row["id"])
    _set_cookie(response, token)
    return _out(row)


@router.post("/logout", status_code=204)
def logout(response: Response, riq_session: Optional[str] = Cookie(None)) -> None:
    with connect() as conn:
        auth.end_session(conn, riq_session)
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.get("/me", response_model=UserOut)
def me(user: sqlite3.Row = CurrentUser) -> dict:
    return _out(user)


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileUpdate, user: sqlite3.Row = CurrentUser) -> dict:
    with connect() as conn:
        conn.execute("UPDATE users SET name = ? WHERE id = ?", (body.name.strip(), user["id"]))
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    return _out(row)


@router.delete("/me", status_code=204)
def delete_me(body: DeleteRequest, request: Request, response: Response, user: sqlite3.Row = CurrentUser) -> None:
    """Deletes the account, its sessions and every saved report. Requires the password."""
    _throttle(request, user["email"])
    if not auth.verify_password(body.password, user["pw_hash"]):
        raise HTTPException(401, "Password is incorrect.")
    with connect() as conn:
        conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))
    response.delete_cookie(SESSION_COOKIE, path="/")


# ---------- Email verification ----------
@router.post("/verify-email", status_code=204)
def verify_email(body: TokenBody, request: Request) -> None:
    _throttle(request, "verify")
    with connect() as conn:
        user_id = auth.consume_token(conn, body.token, "verify")
        if user_id is None:
            raise HTTPException(400, "This link is invalid or has expired. Request a new one from your account page.")
        conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (user_id,))


@router.post("/resend-verification", status_code=204)
def resend_verification(request: Request, tasks: BackgroundTasks, user: sqlite3.Row = CurrentUser) -> None:
    if user["email_verified"]:
        return
    host = request.client.host if request.client else "unknown"
    if not _mail_limit.allow(f"verify|{host}|{user['email']}"):
        raise HTTPException(429, "Too many emails requested. Please wait a few minutes.")
    with connect() as conn:
        _queue_verification(tasks, conn, user)


# ---------- Password reset and change ----------
@router.post("/forgot-password", status_code=202)
def forgot_password(body: EmailOnly, request: Request, tasks: BackgroundTasks) -> dict:
    """Always answers the same way, so it cannot be used to find out which emails have accounts."""
    email = body.email.strip().lower()
    host = request.client.host if request.client else "unknown"
    if not _mail_limit.allow(f"reset|{host}|{email}"):
        raise HTTPException(429, "Too many requests. Please wait a few minutes and try again.")
    with connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if row is not None:
            token = auth.issue_token(conn, row["id"], "reset", timedelta(minutes=settings.reset_token_minutes))
            subject, text = mailer.reset_email(row["name"], _link("reset-password", token))
            tasks.add_task(mailer.send, row["email"], subject, text)
    return {"message": "If an account exists for that email, a reset link is on its way."}


@router.post("/reset-password", status_code=204)
def reset_password(body: ResetBody, request: Request) -> None:
    _check_password(body.password)
    _throttle(request, "reset")
    with connect() as conn:
        user_id = auth.consume_token(conn, body.token, "reset")
        if user_id is None:
            raise HTTPException(400, "This link is invalid or has expired. Request a new reset link.")
        # Opening the emailed link also proves the user controls the address.
        conn.execute("UPDATE users SET pw_hash = ?, email_verified = 1 WHERE id = ?", (auth.hash_password(body.password), user_id))
        auth.end_other_sessions(conn, user_id, None)  # sign out everywhere


@router.post("/change-password", status_code=204)
def change_password(body: ChangePassword, request: Request, user: sqlite3.Row = CurrentUser, riq_session: Optional[str] = Cookie(None)) -> None:
    _check_password(body.newPassword)
    _throttle(request, user["email"])
    if not auth.verify_password(body.currentPassword, user["pw_hash"]):
        raise HTTPException(401, "Current password is incorrect.")
    with connect() as conn:
        conn.execute("UPDATE users SET pw_hash = ? WHERE id = ?", (auth.hash_password(body.newPassword), user["id"]))
        auth.end_other_sessions(conn, user["id"], riq_session)
