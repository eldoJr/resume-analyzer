"""Skills extraction from a curated dictionary (data/skills_dictionary.json).

Matching is dictionary based: each skill has a name and optional aliases, matched on word boundaries
that also work for terms such as "C++", ".NET" and "Node.js". Nothing is inferred beyond the dictionary,
so every match can be explained to the user.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Pattern, Tuple

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

PREFERRED_HINT = re.compile(
    r"\b(preferred|nice to have|nice-to-have|bonus|a plus|is a plus|desirable|ideally)\b", re.I | re.A
)


@dataclass(frozen=True)
class Skill:
    name: str
    category: str
    aliases: Tuple[str, ...] = ()
    family: str = "other"
    # Names that are also ordinary words ("Go", "Excel", "Spring") only match with the capitalization written in the dictionary.
    case_sensitive: bool = False


@lru_cache(maxsize=1)
def _compiled() -> List[Tuple[Skill, Pattern[str]]]:
    raw = json.loads((DATA_DIR / "skills_dictionary.json").read_text(encoding="utf-8"))
    out: List[Tuple[Skill, Pattern[str]]] = []
    for item in raw:
        skill = Skill(item["name"], item["category"], tuple(item.get("aliases", [])), item.get("family", "other"), bool(item.get("caseSensitive", False)))
        # A skill that is also an ordinary word ("Go", "Excel", "Express") matches only as written. Its aliases are
        # distinctive ("Express.js", "Spring Boot"), so they match in any capitalization.
        names = re.escape(skill.name)
        aliases = "|".join(re.escape(a) for a in skill.aliases)
        if skill.case_sensitive:
            terms = names + (rf"|(?i:{aliases})" if aliases else "")
            flags = re.A
        else:
            terms = "|".join(x for x in (names, aliases) if x)
            flags = re.A | re.I
        out.append((skill, re.compile(rf"(?<![\w.#+&])(?:{terms})(?![\w#+&]|\.\w)", flags)))
    return out


def all_skills() -> List[Skill]:
    return [s for s, _ in _compiled()]


def find_skills(text: str) -> Dict[str, Skill]:
    """Skills present in `text`, keyed by canonical name, in dictionary order."""
    return {skill.name: skill for skill, pattern in _compiled() if pattern.search(text)}


def job_skills(description: str) -> List[dict]:
    """Skills a job asks for. A skill in a sentence with a 'nice to have' cue counts as preferred."""
    result: Dict[str, dict] = {}
    for sentence in re.split(r"(?<=[.!?\n])\s+", description):
        importance = "preferred" if PREFERRED_HINT.search(sentence) else "required"
        for skill in find_skills(sentence).values():
            prev = result.get(skill.name)
            if prev is None or (prev["importance"] == "preferred" and importance == "required"):
                result[skill.name] = {"name": skill.name, "category": skill.category, "importance": importance}
    return list(result.values())


def years_required(description: str) -> Optional[int]:
    m = re.search(r"(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?years?", description, re.I | re.A)
    return int(m.group(1)) if m else None


def skill_pattern(name: str) -> Optional[Pattern[str]]:
    for skill, pattern in _compiled():
        if skill.name == name:
            return pattern
    return None


# Skills that are close enough that having one makes the other easy to claim honestly, beyond sharing a family.
_EXTRA_RELATED = {
    "Django": ["Python", "Flask", "FastAPI"], "Flask": ["Python", "Django", "FastAPI"], "FastAPI": ["Python", "Flask", "Django"],
    "React": ["JavaScript", "TypeScript", "Next.js"], "Next.js": ["React", "JavaScript"], "Vue": ["JavaScript", "React"],
    "Angular": ["TypeScript", "JavaScript"], "Spring": ["Java"], "Kubernetes": ["Docker", "AWS", "Terraform"],
    "Terraform": ["AWS", "Docker", "CI/CD"], "GraphQL": ["REST APIs", "Node.js"], "Microservices": ["Docker", "REST APIs"],
}


def related_skills(name: str) -> List[str]:
    """Other dictionary skills in the same family, plus a few close pairs, for pointing at where a skill could be shown."""
    by_name = {s.name: s for s in all_skills()}
    target = by_name.get(name)
    if target is None:
        return []
    out = list(_EXTRA_RELATED.get(name, []))
    out += [s.name for s in by_name.values() if s.family == target.family and s.name != name and s.name not in out]
    return out


# Using the key skill in work necessarily means using the base skill, even if the bullet never names it.
_IMPLIED_BY = {
    "Python": ["Django", "Flask", "FastAPI", "Pandas", "NumPy", "Scikit-learn", "PyTorch", "TensorFlow", "spaCy"],
    "JavaScript": ["React", "Next.js", "Vue", "Angular", "Node.js", "Express"],
    "SQL": ["PostgreSQL", "MySQL", "Snowflake", "BigQuery"],
    "Java": ["Spring"],
    "CSS": ["Tailwind CSS"],
    "Machine Learning": ["Scikit-learn", "PyTorch", "TensorFlow", "Deep Learning"],
}


def implied_by(name: str, shown: Iterable[str]) -> Optional[str]:
    """A skill from `shown` that implies `name`, if any (Django implies Python)."""
    return next((s for s in _IMPLIED_BY.get(name, []) if s in shown), None)


def searched_terms(name: str) -> List[str]:
    """Every spelling the extractor looks for when it checks one skill."""
    for skill in all_skills():
        if skill.name == name:
            return [skill.name, *skill.aliases]
    return [name]
