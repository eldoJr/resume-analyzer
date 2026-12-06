from __future__ import annotations

import json
import sqlite3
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


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_path", str(tmp_path / "test.db"))
    monkeypatch.setattr(auth_routes, "_attempts", SlidingWindow(limit=100))
    init_db()


@pytest.fixture(autouse=True)
def no_real_mail(monkeypatch):
    monkeypatch.setattr(mailer, "send", lambda *a, **k: None)


def new_client() -> TestClient:
    return TestClient(app)


def register(c: TestClient, email="alex@example.com", name="Alex", pw=PW, verified=True):
    res = c.post("/api/auth/register", json={"email": email, "name": name, "password": pw})
    if verified and res.status_code == 201:
        with connect() as conn:
            conn.execute("UPDATE users SET email_verified = 1 WHERE email = ?", (email.lower(),))
    return res


def report(i=0):
    return analyze(GOLD["resume"], "cv.pdf", GOLD["cases"][i]["job"], f"rep-{i}")


# ---------- registration and sign-in ----------
def test_register_sets_httponly_cookie_and_signs_in():
    c = new_client()
    res = register(c)
    assert res.status_code == 201 and res.json() == {"name": "Alex", "email": "alex@example.com", "emailVerified": False}
    cookie = res.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert c.get("/api/auth/me").json()["email"] == "alex@example.com"


def test_register_validation_and_duplicates():
    c = new_client()
    assert register(c, pw="short").status_code == 422
    assert register(c, email="not-an-email").status_code == 422
    assert register(c).status_code == 201
    assert register(new_client(), email="ALEX@example.com").status_code == 409  # case-insensitive


def test_login_errors_do_not_reveal_which_part_was_wrong():
    register(new_client())
    c = new_client()
    wrong_pw = c.post("/api/auth/login", json={"email": "alex@example.com", "password": "nope-nope-nope"})
    unknown = c.post("/api/auth/login", json={"email": "ghost@example.com", "password": PW})
    assert wrong_pw.status_code == unknown.status_code == 401
    assert wrong_pw.json() == unknown.json()
    ok = c.post("/api/auth/login", json={"email": " Alex@Example.com ", "password": PW})
    assert ok.status_code == 200 and c.get("/api/auth/me").status_code == 200


def test_logout_ends_the_session():
    c = new_client()
    register(c)
    assert c.post("/api/auth/logout").status_code == 204
    assert c.get("/api/auth/me").status_code == 401


def test_me_requires_sign_in():
    assert new_client().get("/api/auth/me").status_code == 401


def test_secrets_are_not_stored_in_plain_text():
    c = new_client()
    res = register(c)
    token = c.cookies.get("riq_session")
    assert token
    with connect() as conn:
        dump = " ".join(str(tuple(r)) for t in ("users", "sessions") for r in conn.execute(f"SELECT * FROM {t}"))
        pw_hash = conn.execute("SELECT pw_hash FROM users").fetchone()[0]
    assert token not in dump and PW not in dump
    assert pw_hash.startswith("$argon2id$")
    assert res.status_code == 201


def test_expired_session_is_rejected():
    c = new_client()
    register(c)
    with connect() as conn:
        conn.execute("UPDATE sessions SET expires_at = '2000-01-01T00:00:00+00:00'")
    assert c.get("/api/auth/me").status_code == 401


def test_login_is_rate_limited(monkeypatch):
    register(new_client())
    monkeypatch.setattr(auth_routes, "_attempts", SlidingWindow(limit=3))
    c = new_client()
    codes = [c.post("/api/auth/login", json={"email": "alex@example.com", "password": "wrong-wrong"}).status_code for _ in range(5)]
    assert codes == [401, 401, 401, 429, 429]


def test_profile_update():
    c = new_client()
    register(c)
    assert c.patch("/api/auth/me", json={"name": "Alexandra"}).json()["name"] == "Alexandra"
    assert c.patch("/api/auth/me", json={"name": ""}).status_code == 422


# ---------- reports ----------
def test_reports_require_sign_in():
    c = new_client()
    assert c.get("/api/reports").status_code == 401
    assert c.post("/api/reports", json=report()).status_code == 401


def test_save_list_replace_delete_report():
    c = new_client()
    register(c)
    assert c.post("/api/reports", json=report(0)).status_code == 201
    assert c.post("/api/reports", json=report(1)).status_code == 201
    assert c.post("/api/reports", json=report(0)).status_code == 201  # same id replaces
    listed = c.get("/api/reports").json()
    assert sorted(r["id"] for r in listed) == ["rep-0", "rep-1"]
    assert listed[0]["resumeText"] == GOLD["resume"] and "breakdown" in listed[0]
    assert c.delete("/api/reports/rep-0").status_code == 204
    assert c.delete("/api/reports/rep-0").status_code == 404
    assert [r["id"] for r in c.get("/api/reports").json()] == ["rep-1"]


def test_reports_are_private_to_their_owner():
    a, b = new_client(), new_client()
    register(a)
    register(b, email="bo@example.com", name="Bo")
    a.post("/api/reports", json=report(0))
    assert b.get("/api/reports").json() == []
    assert b.delete("/api/reports/rep-0").status_code == 404
    assert len(a.get("/api/reports").json()) == 1


def test_report_cap(monkeypatch):
    monkeypatch.setattr(settings, "max_reports_per_user", 2)
    c = new_client()
    register(c)
    for i in range(2):
        assert c.post("/api/reports", json=report(i)).status_code == 201
    extra = report(2)
    assert c.post("/api/reports", json=extra).status_code == 409
    assert c.post("/api/reports", json=report(0)).status_code == 201  # replacing is still allowed


def test_invalid_report_is_rejected():
    c = new_client()
    register(c)
    assert c.post("/api/reports", json={"id": "x"}).status_code == 422


# ---------- deleting the account ----------
def test_delete_account_needs_password_and_removes_everything():
    c = new_client()
    register(c)
    c.post("/api/reports", json=report(0))
    assert c.request("DELETE", "/api/auth/me", json={"password": "wrong-wrong-wrong"}).status_code == 401
    assert c.request("DELETE", "/api/auth/me", json={"password": PW}).status_code == 204
    with connect() as conn:
        counts = [conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in ("users", "sessions", "reports")]
    assert counts == [0, 0, 0]
    assert new_client().post("/api/auth/login", json={"email": "alex@example.com", "password": PW}).status_code == 401
