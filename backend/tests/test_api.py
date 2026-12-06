from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from config import settings
from main import app

client = TestClient(app)
GOLD = json.loads((Path(__file__).parent / "golden" / "cases.json").read_text(encoding="utf-8"))
CASE = GOLD["cases"][0]


def test_analyze_returns_frontend_shape():
    res = client.post("/api/analyze", json={"resumeText": GOLD["resume"], "resumeFileName": "cv.pdf", "job": CASE["job"]})
    assert res.status_code == 200
    body = res.json()
    assert 0 <= body["overall"] <= 100
    assert round(sum(c["score"] * c["weight"] for c in body["breakdown"])) == body["overall"]
    assert body["resumeFileName"] == "cv.pdf"
    assert {"id", "createdAt", "breakdown", "skills", "keywords", "sections", "recommendations", "stats"} <= body.keys()
    assert abs(sum(c["weight"] for c in body["breakdown"]) - 1) < 1e-9


def test_analyze_rejects_short_resume_and_job():
    bad = client.post("/api/analyze", json={"resumeText": "too short", "job": CASE["job"]})
    assert bad.status_code == 422
    bad = client.post("/api/analyze", json={"resumeText": GOLD["resume"], "job": {"title": "x", "description": "short"}})
    assert bad.status_code == 422


def test_analyze_rejects_oversized_input():
    res = client.post("/api/analyze", json={"resumeText": "a " * 40_000, "job": CASE["job"]})
    assert res.status_code == 422


def test_ats_endpoint():
    res = client.post("/api/ats", json={"resumeText": GOLD["resume"]})
    assert res.status_code == 200
    body = res.json()
    assert 0 <= body["score"] <= 100 and len(body["checks"]) == 10


def test_job_endpoint():
    res = client.post("/api/job/analyze", json={"description": CASE["job"]["description"]})
    assert res.status_code == 200
    assert res.json()["seniority"] == CASE["insight"]["seniority"]


def test_skills_endpoint():
    res = client.get("/api/skills")
    assert res.status_code == 200 and {"name": "Python", "category": "technical"} in res.json()


def test_analysis_response_explains_itself():
    body = client.post("/api/analyze", json={"resumeText": GOLD["resume"], "job": CASE["job"]}).json()
    assert all(c["method"] and c["inputs"] and c["points"] is not None for c in body["breakdown"])
    assert body["experience"]["reasons"] and body["experience"]["requiredSkills"]
    assert all(s["proof"] in ("demonstrated", "listed") for s in body["skills"]["matched"])
    assert all(s["proof"] is None for s in body["skills"]["missing"])
    assert any(r["jobQuote"] for r in body["recommendations"])
    assert all(isinstance(s["optional"], bool) for s in body["sections"])


def test_reports_saved_before_the_new_fields_still_load(tmp_path, monkeypatch):
    from modules.db import connect, init_db

    monkeypatch.setattr(settings, "database_path", str(tmp_path / "old.db"))
    init_db()
    c = TestClient(app)
    c.post("/api/auth/register", json={"email": "old@example.com", "name": "Old", "password": "a long enough pw"})
    old = client.post("/api/analyze", json={"resumeText": GOLD["resume"], "job": CASE["job"]}).json()
    for key in ("experience", "quantifiedLines", "unquantifiedLines"):
        old.pop(key)
    for comp in old["breakdown"]:
        for key in ("points", "method", "inputs"):
            comp.pop(key)
    for skill in old["skills"]["matched"]:
        for key in ("proof", "evidence", "impliedBy"):
            skill.pop(key, None)
    with connect() as conn:
        conn.execute("UPDATE users SET email_verified = 1")
        user_id = conn.execute("SELECT id FROM users").fetchone()[0]
        conn.execute("INSERT INTO reports (user_id, id, created_at, payload) VALUES (?, ?, ?, ?)", (user_id, old["id"], old["createdAt"], json.dumps(old)))
    res = c.get("/api/reports")
    assert res.status_code == 200 and res.json()[0]["id"] == old["id"]
    assert res.json()[0]["experience"] is None and res.json()[0]["breakdown"][0]["inputs"] == []


def test_api_returns_the_evidence_and_diagnostics():
    resume = "Sam Rivera\nsam@example.com\n\nInternships\nIntern, Pixel Forge — Jul 2024 – Jul 2025\n- Built a React dashboard used by 40 people.\n- Built APIs for reporting.\n\nProjects\nHabit tracker in Node.js with 200 weekly users.\n"
    job = {"title": "Dev", "company": "Acme", "description": "You need React, Node.js and REST APIs. 1+ years."}
    body = client.post("/api/analyze", json={"resumeText": resume, "job": job}).json()
    rest = next(s for s in body["skills"]["missing"] if s["name"] == "REST APIs")
    assert "RESTful" in rest["searched"] and rest["nearMatches"][0]["why"] == 'mentions "apis" but not REST APIs' and rest["points"] == 0
    react = next(s for s in body["skills"]["matched"] if s["name"] == "React")
    assert react["evidence"][0]["entry"] == "Intern, Pixel Forge — Jul 2024 – Jul 2025" and react["explanation"].startswith("Counts in full")
    kinds = {w["kind"]: w["counts"] for w in body["experience"]["workItems"]}
    assert kinds == {"internship": "skills and years", "project": "skills only"}
    assert body["experience"]["requiredSkills"][0]["shownIn"]
    structure = next(b for b in body["breakdown"] if b["key"] == "structure")
    assert len(structure["criteria"]) == 3 and "does not judge" in structure["limits"]
    assert all(k["searched"] and isinstance(k["lowSignal"], bool) for k in body["keywords"])
