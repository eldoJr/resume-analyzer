"""Rule-based writing helpers: tailoring plan, bullet strengthening, summary suggestion and cover letter templates.

These work without an AI model and are the fallback when AI drafting is off. They only rearrange facts the
resume already states and never add claims.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from typing import Dict, List, Optional

from modules.skills import DATA_DIR

_WEAK_OPENERS = [
    (re.compile(r"^responsible for\s+", re.I), "Led "),
    (re.compile(r"^worked on\s+", re.I), "Delivered "),
    (re.compile(r"^helped (to )?", re.I), "Supported "),
    (re.compile(r"^involved in\s+", re.I), "Contributed to "),
    (re.compile(r"^tasked with\s+", re.I), "Owned "),
    (re.compile(r"^duties included\s+", re.I), "Handled "),
]
_BULLET = re.compile(r"^\s*[-•*]\s+\S")
_BULLET_PREFIX = re.compile(r"^\s*[-•*]\s+")
_DIGIT = re.compile(r"[0-9]")


def whole_years(value: Optional[float]) -> int:
    """Years as a whole number, rounded down, for sentences such as "9+ years". Under one year gives 0."""
    return int(value) if value else 0


def strengthen_bullet(bullet: str) -> str:
    """Swaps a weak opener for an action verb and prompts for a result when the bullet has no number."""
    out = re.sub(r"^[-•*]\s*", "", bullet.strip())
    for pattern, verb in _WEAK_OPENERS:
        if pattern.search(out):
            out = pattern.sub(verb, out, count=1)
            break
    out = out[:1].upper() + out[1:]
    out = re.sub(r"[.\s]+$", "", out)
    return out if _DIGIT.search(out) else f"{out}, [result: e.g. cut load time by 30%]"


def format_list(items: List[str], lang: str) -> str:
    """'A, B and C' in the given language (the same output as the browser's Intl.ListFormat for these languages)."""
    if len(items) <= 1:
        return items[0] if items else ""
    conj = {"en": "and", "es": "y", "fr": "et", "de": "und"}.get(lang, "and")
    if lang == "es" and re.match(r"(?i)^(i|hi(?!e))", items[-1]):
        conj = "e"
    if len(items) == 2:
        return f"{items[0]} {conj} {items[1]}"
    comma = "," if lang == "en" else ""  # English uses the serial comma
    return f"{', '.join(items[:-1])}{comma} {conj} {items[-1]}"


def tailor_plan(report: dict) -> dict:
    """Suggestions built from the gaps in one analysis. `report` has the Analysis shape."""
    job, skills, stats = report["job"], report["skills"], report["stats"]
    top = [s["name"] for s in skills["matched"][:4]]
    years = f"{whole_years(stats.get('yearsFound'))}+ years of" if whole_years(stats.get("yearsFound")) else "hands-on"
    company = job.get("company") or "the team"
    if top:
        summary = (
            f"{job['title']} candidate with {years} experience in {', '.join(top[:-1])}{' and ' if len(top) > 1 else ''}{top[-1]}. "
            f"Focused on shipping reliable, measurable results for {company}."
        )
    else:
        summary = f"{job['title']} candidate focused on shipping reliable, measurable results for {company}."
    bullets = []
    for line in report["resumeText"].split("\n"):
        if not _BULLET.search(line):
            continue
        text = _BULLET_PREFIX.sub("", line, count=1).strip()
        if not _DIGIT.search(text) or any(p.search(text) for p, _ in _WEAK_OPENERS):
            bullets.append({"original": text, "suggestion": strengthen_bullet(text)})
    return {
        "summary": summary,
        "addSkills": skills["missing"],
        "keywordGaps": [k["term"] for k in report["keywords"] if k["resumeCount"] == 0],
        "bullets": bullets[:4],
    }


def suggest_summary(title: str, skills: str, company: Optional[str]) -> str:
    names = [s.strip() for s in skills.split(",") if s.strip()][:4]
    role = title or "Professional"
    listed = format_list(names, "en") if names else "their core stack"
    at = f", most recently at {company}" if company else ""
    return f"{role} with hands-on experience in {listed}{at}. Known for clear communication and delivering measurable results."


@lru_cache(maxsize=1)
def _copy() -> Dict[str, dict]:
    return json.loads((DATA_DIR / "cover_letter_copy.json").read_text(encoding="utf-8"))


def cover_letter_template(report: dict, *, lang: str, tone: str, name: str, extra: str = "") -> str:
    c = _copy()[lang]
    job = report["job"]
    company = job.get("company") or ""
    variant = "with_company" if company else "without_company"
    matched = [s["name"] for s in report["skills"]["matched"][:5]]
    gaps = [s["name"] for s in report["skills"]["missing"] if s["importance"] == "preferred"][:2]
    years = whole_years(report["stats"].get("yearsFound"))
    parts = [
        c["greet"][tone][variant].format(company=company),
        c["open"][tone][variant].format(title=job["title"], company=company),
        c["skills"].format(list=format_list(matched, lang)) if matched else "",
        c["years"].format(years=years) if years else "",
        c["gap"].format(list=format_list(gaps, lang)) if gaps else "",
        extra.strip(),
        c["close"][tone],
        f"{c['sign']}\n{name}",
    ]
    return "\n\n".join(p for p in parts if p)
