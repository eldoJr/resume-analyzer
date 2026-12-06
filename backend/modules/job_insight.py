"""Job description analyzer: what a posting asks for, before any resume is involved."""
from __future__ import annotations

import re

from modules.matching import top_keywords
from modules.skills import job_skills, years_required

_LEVEL = re.compile(r"\b(intern|junior|entry[- ]level|mid[- ]level|senior|staff|principal|lead|head of|director|manager)\b", re.I | re.A)
_VERB_LINE = re.compile(r"^(you will|you'll|build|design|lead|own|develop|work|partner|mentor|deliver|drive|collaborate|maintain)", re.I)


def analyze_job(description: str) -> dict:
    skills = job_skills(description)
    level = _LEVEL.search(description)
    if re.search(r"\bremote\b", description, re.I | re.A):
        mode = "Remote"
    elif re.search(r"\bhybrid\b", description, re.I | re.A):
        mode = "Hybrid"
    elif re.search(r"\bon[- ]?site|in[- ]office\b", description, re.I | re.A):
        mode = "On-site"
    else:
        mode = "Not stated"
    bullets = [re.sub(r"^\s*[-•*]\s+", "", l).strip() for l in description.split("\n") if re.match(r"^\s*[-•*]\s+\S", l)]
    verbs = [s for s in (p.strip() for p in re.split(r"(?<=[.!?])\s+|\n", description)) if _VERB_LINE.search(s)]
    skill_names = {s["name"].lower() for s in skills}
    return {
        "seniority": level.group(1)[0].upper() + level.group(1)[1:].lower() if level else "Not stated",
        "years": years_required(description),
        "workMode": mode,
        "required": [s for s in skills if s["importance"] == "required"],
        "preferred": [s for s in skills if s["importance"] == "preferred"],
        "keywords": [k["term"] for k in top_keywords(description, "", skill_names)],
        "responsibilities": (bullets or verbs)[:6],
        "words": len(description.split()),
    }
