"""ATS checks versus the reference output captured from the original in-browser implementation.

The scoring engine is covered by tests/test_scoring.py (hand-computed values) and tests/test_regression.py.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from modules.ats import ats_checks

GOLD = json.loads((Path(__file__).parent / "golden" / "cases.json").read_text(encoding="utf-8"))
RESUME = GOLD["resume"]
CASES = GOLD["cases"]


@pytest.mark.parametrize("case", CASES[:1], ids=["sample resume"])
def test_ats_checks_match_reference(case):
    assert [[c["id"], c["status"], c["detail"]] for c in ats_checks(RESUME)] == case["ats"]
