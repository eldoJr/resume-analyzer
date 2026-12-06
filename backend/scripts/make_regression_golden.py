"""Regenerates tests/golden/regression.json from the current engine.

Run this only after a deliberate change to scoring or wording, then review the diff of the JSON file:
every changed number should be explained by the change you made.

Usage (from backend/): python scripts/make_regression_golden.py
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from modules.ats import ats_checks  # noqa: E402
from modules.job_insight import analyze_job  # noqa: E402
from modules.matching import analyze  # noqa: E402

TESTS = Path(__file__).resolve().parent.parent / "tests"
FIXED_TODAY = date(2026, 6, 1)  # 'Present' needs a fixed date or the numbers drift every month


def main() -> None:
    src = json.loads((TESTS / "golden" / "cases.json").read_text(encoding="utf-8"))
    resumes = {p.stem: p.read_text(encoding="utf-8") for p in sorted((TESTS / "fixtures" / "resumes").glob("*.txt"))}
    resumes["sample"] = src["resume"]
    out = {"today": FIXED_TODAY.isoformat(), "analyses": {}, "insights": [], "ats": {}}
    for ci, case in enumerate(src["cases"]):
        for name, text in resumes.items():
            a = analyze(text, f"{name}.txt", case["job"], "g", today=FIXED_TODAY)
            out["analyses"][f"{ci}|{name}"] = {
                "overall": a["overall"],
                "scores": {b["key"]: b["score"] for b in a["breakdown"]},
                "matched": [[s["name"], s["proof"]] for s in a["skills"]["matched"]],
                "missing": [s["name"] for s in a["skills"]["missing"]],
                "keywords": [[k["term"], k["resumeCount"]] for k in a["keywords"]],
                "stats": a["stats"],
                "recs": [[r["priority"], r["title"]] for r in a["recommendations"]],
            }
        out["insights"].append(analyze_job(case["job"]["description"]))
    for name, text in resumes.items():
        out["ats"][name] = [[c["id"], c["status"]] for c in ats_checks(text)]
    (TESTS / "golden" / "regression.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {len(out['analyses'])} analyses")


if __name__ == "__main__":
    main()
