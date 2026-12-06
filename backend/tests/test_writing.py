"""Server writing helpers must reproduce the reference output of the in-browser versions they replace."""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from modules import tailoring
from modules.matching import WEIGHTS

GOLD = json.loads((Path(__file__).parent / "golden" / "tools.json").read_text(encoding="utf-8"))
client = TestClient(app)
CASES = GOLD["cases"]


def normalize_plan(plan: dict) -> dict:
    return {"summary": plan["summary"], "addSkills": plan["addSkills"], "keywordGaps": plan["keywordGaps"], "bullets": plan["bullets"]}


@pytest.mark.parametrize("i", range(len(CASES)))
def test_tailor_plan_matches_reference(i):
    assert normalize_plan(tailoring.tailor_plan(CASES[i]["analysis"])) == normalize_plan(CASES[i]["plan"])


@pytest.mark.parametrize("i", range(len(CASES)))
def test_cover_letters_match_reference_in_every_language_and_tone(i):
    for key, expected in CASES[i]["letters"].items():
        lang, tone = key.split("|")
        got = tailoring.cover_letter_template(CASES[i]["analysis"], lang=lang, tone=tone, name="Alex Morgan", extra=CASES[i]["extra"])
        assert got == expected, key


def test_strengthen_bullet_matches_reference():
    for original, expected in GOLD["bullets"]:
        assert tailoring.strengthen_bullet(original) == expected


def test_summary_suggestion_matches_reference():
    for args, expected in GOLD["summaries"]:
        assert tailoring.suggest_summary(args["title"], args["skills"], args["company"]) == expected


def test_weights_sum_to_one():
    assert abs(sum(WEIGHTS.values()) - 1) < 1e-9


# ---------- endpoints ----------
def test_plan_endpoint():
    res = client.post("/api/optimize/plan", json=CASES[0]["analysis"])
    assert res.status_code == 200
    assert res.json()["summary"] == CASES[0]["plan"]["summary"]


def test_cover_letter_endpoint_and_validation():
    body = {"report": CASES[0]["analysis"], "language": "de", "tone": "friendly", "name": "Alex Morgan", "extra": CASES[0]["extra"]}
    assert client.post("/api/cover-letter/template", json=body).json()["letter"] == CASES[0]["letters"]["de|friendly"]
    assert client.post("/api/cover-letter/template", json={**body, "language": "xx"}).status_code == 422


def test_builder_endpoints():
    res = client.post("/api/builder/strengthen", json={"bullets": ["Responsible for the dashboard", "  "]})
    assert res.json()["bullets"][0].startswith("Led the dashboard") and res.json()["bullets"][1] == "  "
    res = client.post("/api/builder/summary", json={"title": "Engineer", "skills": "Python, Go", "company": None})
    assert res.json()["summary"].startswith("Engineer with hands-on experience in Python and Go.")


def test_scoring_endpoint():
    rows = client.get("/api/scoring").json()["weights"]
    assert [r["key"] for r in rows] == list(WEIGHTS) and all(r["label"] and r["how"] for r in rows)
