from __future__ import annotations

import json
import re
import smtplib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api import auth_routes
from config import settings
from main import app
from modules import mailer
from modules.db import connect, init_db
from modules.matching import analyze
from modules.ratelimit import SlidingWindow

GOLD = json.loads((Path(__file__).parent / "golden" / "cases.json").read_text(encoding="utf-8"))
PW = "correct horse battery"
NEW_PW = "a brand new passphrase"


@pytest.fixture(autouse=True)
def setup(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_path", str(tmp_path / "t.db"))
    monkeypatch.setattr(auth_routes, "_attempts", SlidingWindow(limit=100))
    monkeypatch.setattr(auth_routes, "_mail_limit", SlidingWindow(limit=100))
    init_db()


@pytest.fixture
def outbox(monkeypatch):
    box = []
    monkeypatch.setattr(mailer, "send", lambda to, subject, body: box.append({"to": to, "subject": subject, "body": body}))
    return box


def token_in(mail) -> str:
    m = re.search(r"token=([\w-]+)", mail["body"])
    assert m, mail["body"]
    return m.group(1)


def signup(email="alex@example.com"):
    c = TestClient(app)
    assert c.post("/api/auth/register", json={"email": email, "name": "Alex", "password": PW}).status_code == 201
    return c


def report():
    return analyze(GOLD["resume"], "cv.pdf", GOLD["cases"][0]["job"], "rep-0")


# ---------- email verification ----------
def test_signup_sends_a_verification_link_to_the_site(outbox):
    signup()
    assert len(outbox) == 1 and outbox[0]["to"] == "alex@example.com"
    assert outbox[0]["body"].count(f"{settings.public_url}/verify-email?token=") == 1


def test_verifying_unlocks_saving_reports(outbox):
    c = signup()
    assert c.get("/api/auth/me").json()["emailVerified"] is False
    blocked = c.post("/api/reports", json=report())
    assert blocked.status_code == 403 and "Verify your email" in blocked.json()["detail"]
    token = token_in(outbox[0])
    assert c.post("/api/auth/verify-email", json={"token": token}).status_code == 204
    assert c.get("/api/auth/me").json()["emailVerified"] is True
    assert c.post("/api/reports", json=report()).status_code == 201


def test_verification_link_works_once_and_rejects_garbage(outbox):
    c = signup()
    token = token_in(outbox[0])
    assert c.post("/api/auth/verify-email", json={"token": token}).status_code == 204
    assert c.post("/api/auth/verify-email", json={"token": token}).status_code == 400
    assert c.post("/api/auth/verify-email", json={"token": "x" * 43}).status_code == 400


def test_expired_verification_link_is_rejected(outbox):
    c = signup()
    with connect() as conn:
        conn.execute("UPDATE tokens SET expires_at = '2000-01-01T00:00:00+00:00'")
    assert c.post("/api/auth/verify-email", json={"token": token_in(outbox[0])}).status_code == 400


def test_resend_replaces_the_old_link(outbox):
    c = signup()
    assert c.post("/api/auth/resend-verification").status_code == 204
    assert len(outbox) == 2
    assert c.post("/api/auth/verify-email", json={"token": token_in(outbox[0])}).status_code == 400
    assert c.post("/api/auth/verify-email", json={"token": token_in(outbox[1])}).status_code == 204
    assert c.post("/api/auth/resend-verification").status_code == 204 and len(outbox) == 2  # already verified: no mail


def test_resend_requires_sign_in():
    assert TestClient(app).post("/api/auth/resend-verification").status_code == 401


# ---------- password reset ----------
def test_forgot_password_answers_the_same_for_unknown_emails(outbox):
    signup()
    outbox.clear()
    c = TestClient(app)
    known = c.post("/api/auth/forgot-password", json={"email": "ALEX@example.com"})
    unknown = c.post("/api/auth/forgot-password", json={"email": "ghost@example.com"})
    assert known.status_code == unknown.status_code == 202 and known.json() == unknown.json()
    assert len(outbox) == 1 and outbox[0]["to"] == "alex@example.com"
    assert "/reset-password?token=" in outbox[0]["body"]


def test_reset_sets_new_password_and_signs_out_other_devices(outbox):
    phone = signup()
    laptop = TestClient(app)
    laptop.post("/api/auth/login", json={"email": "alex@example.com", "password": PW})
    outbox.clear()
    TestClient(app).post("/api/auth/forgot-password", json={"email": "alex@example.com"})
    token = token_in(outbox[0])
    assert TestClient(app).post("/api/auth/reset-password", json={"token": token, "password": NEW_PW}).status_code == 204
    assert phone.get("/api/auth/me").status_code == 401 and laptop.get("/api/auth/me").status_code == 401
    c = TestClient(app)
    assert c.post("/api/auth/login", json={"email": "alex@example.com", "password": PW}).status_code == 401
    ok = c.post("/api/auth/login", json={"email": "alex@example.com", "password": NEW_PW})
    assert ok.status_code == 200 and ok.json()["emailVerified"] is True  # the emailed link proved ownership


def test_reset_link_is_single_use_and_checks_password_rules(outbox):
    signup()
    outbox.clear()
    c = TestClient(app)
    c.post("/api/auth/forgot-password", json={"email": "alex@example.com"})
    token = token_in(outbox[0])
    assert c.post("/api/auth/reset-password", json={"token": token, "password": "short"}).status_code == 422
    assert c.post("/api/auth/reset-password", json={"token": token, "password": NEW_PW}).status_code == 204
    assert c.post("/api/auth/reset-password", json={"token": token, "password": NEW_PW + "x"}).status_code == 400


def test_expired_reset_link_is_rejected(outbox):
    signup()
    outbox.clear()
    c = TestClient(app)
    c.post("/api/auth/forgot-password", json={"email": "alex@example.com"})
    with connect() as conn:
        conn.execute("UPDATE tokens SET expires_at = '2000-01-01T00:00:00+00:00' WHERE purpose = 'reset'")
    assert c.post("/api/auth/reset-password", json={"token": token_in(outbox[0]), "password": NEW_PW}).status_code == 400


def test_a_verification_token_cannot_reset_a_password(outbox):
    c = signup()
    assert c.post("/api/auth/reset-password", json={"token": token_in(outbox[0]), "password": NEW_PW}).status_code == 400


def test_tokens_are_stored_hashed(outbox):
    signup()
    token = token_in(outbox[0])
    with connect() as conn:
        dump = " ".join(str(tuple(r)) for r in conn.execute("SELECT * FROM tokens"))
    assert token not in dump and "verify" in dump


def test_forgot_password_is_rate_limited(monkeypatch):
    monkeypatch.setattr(auth_routes, "_mail_limit", SlidingWindow(limit=2))
    c = TestClient(app)
    codes = [c.post("/api/auth/forgot-password", json={"email": "alex@example.com"}).status_code for _ in range(3)]
    assert codes == [202, 202, 429]


# ---------- change password ----------
def test_change_password_keeps_this_session_and_ends_others():
    here = signup()
    other = TestClient(app)
    other.post("/api/auth/login", json={"email": "alex@example.com", "password": PW})
    assert here.post("/api/auth/change-password", json={"currentPassword": "wrong-wrong-wrong", "newPassword": NEW_PW}).status_code == 401
    assert here.post("/api/auth/change-password", json={"currentPassword": PW, "newPassword": "short"}).status_code == 422
    assert here.post("/api/auth/change-password", json={"currentPassword": PW, "newPassword": NEW_PW}).status_code == 204
    assert here.get("/api/auth/me").status_code == 200
    assert other.get("/api/auth/me").status_code == 401
    assert TestClient(app).post("/api/auth/login", json={"email": "alex@example.com", "password": NEW_PW}).status_code == 200


# ---------- delivery ----------
def test_without_smtp_the_message_is_logged_not_sent(monkeypatch, caplog):
    monkeypatch.setattr(settings, "smtp_host", "")
    with caplog.at_level("WARNING", logger="resumeiq.mail"):
        mailer.send("a@example.com", "Subject", "body with link")
    assert "EMAIL NOT SENT" in caplog.text


def test_smtp_delivery_and_failure_handling(monkeypatch):
    sent = {}

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            sent["conn"] = (host, port)

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def starttls(self):
            sent["tls"] = True

        def login(self, u, p):
            sent["login"] = u

        def send_message(self, msg):
            sent["to"], sent["subject"] = msg["To"], msg["Subject"]

    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_user", "user")
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    mailer.send("a@example.com", "Hello", "body")
    assert sent == {"conn": ("smtp.example.com", 587), "tls": True, "login": "user", "to": "a@example.com", "subject": "Hello"}

    class Broken(FakeSMTP):
        def send_message(self, msg):
            raise smtplib.SMTPException("down")

    monkeypatch.setattr(smtplib, "SMTP", Broken)
    mailer.send("a@example.com", "Hello", "body")  # must not raise


def test_old_database_is_migrated_without_losing_users(tmp_path, monkeypatch):
    import sqlite3

    path = tmp_path / "old.db"
    old = sqlite3.connect(path)
    old.executescript(
        "CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw_hash TEXT NOT NULL, created_at TEXT NOT NULL);"
        "INSERT INTO users (email, name, pw_hash, created_at) VALUES ('old@example.com', 'Old', 'x', '2025-01-01');"
    )
    old.commit()
    old.close()
    monkeypatch.setattr(settings, "database_path", str(path))
    init_db()
    init_db()  # running twice is safe
    with connect() as conn:
        row = conn.execute("SELECT email, email_verified FROM users").fetchone()
    assert (row["email"], row["email_verified"]) == ("old@example.com", 0)
