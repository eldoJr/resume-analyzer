"""Prints component scores for every fixture resume against one job, to sanity-check the weights.

Usage (from backend/): python scripts/score_matrix.py [job_index]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from modules.matching import analyze  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent / "tests"
JOBS = json.loads((ROOT / "golden" / "cases.json").read_text(encoding="utf-8"))["cases"]


def matrix(job_index: int = 0) -> list:
    job = JOBS[job_index]["job"]
    rows = []
    for path in sorted((ROOT / "fixtures" / "resumes").glob("*.txt")):
        a = analyze(path.read_text(encoding="utf-8"), path.name, job, "m")
        scores = {b["key"]: b["score"] for b in a["breakdown"]}
        rows.append((path.stem, a["overall"], scores, a["stats"]))
    return rows


if __name__ == "__main__":
    idx = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    print(f"Job: {JOBS[idx]['job']['title']}\n")
    print(f"{'resume':<20}{'OVERALL':>8}{'skills':>8}{'semantic':>9}{'exper':>7}{'keywords':>9}{'struct':>8}   years found/asked  quantified")
    for name, overall, s, st in matrix(idx):
        print(f"{name:<20}{overall:>8}{s['skills']:>8}{s['semantic']:>9}{s['experience']:>7}{s['keywords']:>9}{s['structure']:>8}   {st['yearsFound']}/{st['yearsRequired']}  {st['quantifiedBullets']}")
