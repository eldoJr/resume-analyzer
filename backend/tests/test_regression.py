"""Pins today's scores for the sample resume and the fixture resumes against all three sample jobs.

If a deliberate scoring change makes this fail: run scripts/make_regression_golden.py, review the diff of
tests/golden/regression.json, and commit it with the change. Each changed number should be explainable.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from modules.ats import ats_checks
from modules.job_insight import analyze_job
from modules.matching import analyze

TESTS = Path(__file__).parent
GOLD = json.loads((TESTS / "golden" / "regression.json").read_text(encoding="utf-8"))
SRC = json.loads((TESTS / "golden" / "cases.json").read_text(encoding="utf-8"))
RESUMES = {p.stem: p.read_text(encoding="utf-8") for p in sorted((TESTS / "fixtures" / "resumes").glob("*.txt"))}
RESUMES["sample"] = SRC["resume"]
TODAY = date.fromisoformat(GOLD["today"])


@pytest.mark.parametrize("key", sorted(GOLD["analyses"]))
def test_analysis_is_unchanged(key):
    ci, name = key.split("|")
    a = analyze(RESUMES[name], f"{name}.txt", SRC["cases"][int(ci)]["job"], "g", today=TODAY)
    exp = GOLD["analyses"][key]
    assert a["overall"] == exp["overall"]
    assert {b["key"]: b["score"] for b in a["breakdown"]} == exp["scores"]
    assert [[s["name"], s["proof"]] for s in a["skills"]["matched"]] == exp["matched"]
    assert [s["name"] for s in a["skills"]["missing"]] == exp["missing"]
    assert [[k["term"], k["resumeCount"]] for k in a["keywords"]] == exp["keywords"]
    assert a["stats"] == exp["stats"]
    assert [[r["priority"], r["title"]] for r in a["recommendations"]] == exp["recs"]


@pytest.mark.parametrize("ci", range(3))
def test_job_insight_is_unchanged(ci):
    assert analyze_job(SRC["cases"][ci]["job"]["description"]) == GOLD["insights"][ci]


@pytest.mark.parametrize("name", sorted(RESUMES))
def test_ats_checks_are_unchanged(name):
    assert [[c["id"], c["status"]] for c in ats_checks(RESUMES[name])] == GOLD["ats"][name]
