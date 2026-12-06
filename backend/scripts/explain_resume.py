"""Prints everything the engine found for one resume and one job, so a person can check it by eye.

Usage (from backend/, virtualenv active):
    python scripts/explain_resume.py RESUME JOB            # RESUME: .pdf .docx or .txt   JOB: a .txt file
    python scripts/explain_resume.py RESUME --job-index 0  # use one of the three sample jobs

Nothing is stored or sent anywhere. The output answers: which skills matched and where, which are missing and what was
searched for, how experience was read (roles, internships, projects), and what each score does and does not measure.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from modules.matching import analyze  # noqa: E402
from utils.file_handler import FileValidationError, extract_text  # noqa: E402

SAMPLE_JOBS = Path(__file__).resolve().parent.parent / "tests" / "golden" / "cases.json"


def load_resume(path: Path) -> str:
    if path.suffix.lower() in (".pdf", ".docx"):
        try:
            return extract_text(path.name, path.read_bytes(), 20 * 1024 * 1024).text
        except FileValidationError as exc:
            raise SystemExit(f"Could not read {path.name}: {exc}")
    return path.read_text(encoding="utf-8")


def rule(title: str) -> None:
    print(f"\n{title}\n{'-' * len(title)}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("resume", type=Path)
    ap.add_argument("job", type=Path, nargs="?")
    ap.add_argument("--job-index", type=int, help="use sample job 0, 1 or 2 instead of a file")
    ap.add_argument("--json", action="store_true", help="print the raw API response instead")
    args = ap.parse_args()

    text = load_resume(args.resume)
    if args.job_index is not None:
        job = json.loads(SAMPLE_JOBS.read_text(encoding="utf-8"))["cases"][args.job_index]["job"]
    elif args.job:
        job = {"title": args.job.stem, "company": "", "description": args.job.read_text(encoding="utf-8")}
    else:
        raise SystemExit("Give a job file or --job-index.")
    a = analyze(text, args.resume.name, job)
    if args.json:
        print(json.dumps(a, indent=1, ensure_ascii=False))
        return

    print(f"{args.resume.name} against {job['title']}: overall {a['overall']}")
    rule("Scores (weight x score = points)")
    for b in a["breakdown"]:
        print(f"  {b['label']:<22} {b['weight'] * 100:>3.0f}% x {b['score']:>3} = {b['points']:>5.1f}")
        print(f"      {b['note']}")
        print(f"      does not measure: {b['limits']}")

    rule("Skills the job asks for that were FOUND")
    for s in a["skills"]["matched"]:
        print(f"  [{s['importance']}] {s['name']}: {s['explanation']}")
        for e in s["evidence"]:
            print(f"      evidence ({e['section']}{' › ' + e['entry'] if e['entry'] else ''}): {e['line']}")

    rule("Skills the job asks for that were NOT found")
    for s in a["skills"]["missing"]:
        print(f"  [{s['importance']}] {s['name']}: searched for {', '.join(s['searched'])}")
        for n in s["nearMatches"]:
            print(f"      closest text ({n['section']}): {n['line']}   <- {n['why']}")
        if s["relatedShown"]:
            print(f"      related skills you do show: {', '.join(s['relatedShown'])}")

    ex = a["experience"]
    rule("Experience")
    for line in ex["reasons"]:
        print(f"  - {line}")
    print("  Entries read:")
    for w in ex["workItems"]:
        years = f", {w['years']} yrs" if w["years"] else ""
        print(f"    {w['label']:<18} {w['title']}  [{w['dates'] or 'no dates'}{years}] counts for {w['counts']}; job skills here: {', '.join(w['skills']) or 'none'}")
    print("  Policy:")
    for line in ex["policy"]:
        print(f"    * {line}")

    rule("Keywords (non-skill words from the job; skills are scored separately)")
    for k in a["keywords"]:
        flag = " (appears once in the job: weak signal)" if k["lowSignal"] else ""
        found = f"found: {k['evidence']}" if k["resumeCount"] else f"NOT found (searched {k['searched']})"
        print(f"  {k['term']:<16} job x{k['jobCount']}, resume x{k['resumeCount']}  {found}{flag}")

    st = next(b for b in a["breakdown"] if b["key"] == "structure")
    rule("Structure criteria")
    for c in st["criteria"]:
        print(f"  {c['label']:<28} {c['earned']:g}/{c['possible']:g}  {c['detail']}")

    rule("Recommendations")
    for r in a["recommendations"]:
        gain = f" (about +{r['estimatedGain']} points)" if r["estimatedGain"] else ""
        print(f"  [{r['priority']}] {r['title']}{gain}\n      {r['detail']}")
        if r["jobQuote"]:
            print(f"      the job says: {r['jobQuote']}")
        if r["resumeLine"]:
            print(f"      your resume says: {r['resumeLine']}")


if __name__ == "__main__":
    main()
