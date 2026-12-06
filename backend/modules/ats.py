"""ATS readability checks on extracted resume text, as a parser would see it."""
from __future__ import annotations

import re
from typing import Dict, List, Optional

from modules.matching import _metric_text, has_contact

HEADINGS = {
    "Summary": r"^\s*(summary|profile|about me|professional summary|objective)\s*:?\s*$",
    "Experience": r"^\s*(experience|work experience|employment|work history|professional experience)\s*:?\s*$",
    "Education": r"^\s*(education|academic|qualifications)\s*:?\s*$",
    "Skills": r"^\s*(skills|technical skills|core skills|competencies)\s*:?\s*$",
}
_FLAGS = re.I | re.M | re.A


def ats_checks(text: str) -> List[dict]:
    word_count = len(text.split())
    lines = text.split("\n")
    checks: List[dict] = []

    def add(id_: str, label: str, status: str, detail: str, fix: Optional[str] = None) -> None:
        checks.append({"id": id_, "label": label, "status": status, "detail": detail, "fix": fix})

    email, phone = has_contact(text)
    add(
        "contact", "Contact details in the text",
        "pass" if email and phone else "warn" if email or phone else "fail",
        "Email and phone found." if email and phone else "Email found, phone missing." if email
        else "Phone found, email missing." if phone else "No email or phone found.",
        "Put email and phone in the body of the page, not in a header or footer, which many parsers skip.",
    )

    found = [name for name, rx in HEADINGS.items() if re.search(rx, text, _FLAGS)]
    missing = [h for h in HEADINGS if h not in found]
    add(
        "headings", "Standard section headings",
        "pass" if len(found) == 4 else "warn" if len(found) >= 2 else "fail",
        "Summary, Experience, Education and Skills found." if len(found) == 4 else f"Missing: {', '.join(missing)}.",
        'Use plain headings such as "Experience" and "Education". Creative names confuse section detection.',
    )

    month_style = bool(re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}", text, re.I | re.A))
    numeric_style = bool(re.search(r"\b\d{1,2}/(19|20)\d{2}\b", text, re.A))
    any_dates = bool(re.search(r"\b(19|20)\d{2}\b", text, re.A))
    add(
        "dates", "Consistent date format",
        "fail" if not any_dates else "warn" if month_style and numeric_style else "pass",
        "No dates found." if not any_dates else 'Mixes "Mar 2021" and "03/2021" styles.' if month_style and numeric_style else "Dates follow one style.",
        'Pick one format, for example "Mar 2021 - Jun 2023", and use it everywhere.',
    )

    column_like = len([l for l in lines if re.search(r"\t|\S {4,}\S", l)])
    add(
        "layout", "Single-column layout",
        "pass" if column_like == 0 else "warn" if column_like < 4 else "fail",
        "No signs of columns or tables." if column_like == 0 else f"{column_like} lines look like columns or table cells.",
        "Tables and multi-column layouts can be read out of order. Use one column.",
    )

    odd = len(re.findall(r"[★☆●■□▪►➢✓✔✦◆♦│┃║]", text))
    add(
        "symbols", "Plain characters",
        "pass" if odd == 0 else "warn" if odd < 6 else "fail",
        "No decorative symbols." if odd == 0 else f"{odd} decorative symbols found.",
        "Replace icons, stars and box characters with a standard bullet or hyphen.",
    )

    bullets = len([l for l in lines if re.match(r"^\s*[-•*]\s+\S", l)])
    add(
        "bullets", "Bulleted achievements",
        "pass" if bullets >= 6 else "warn" if bullets >= 2 else "fail",
        f"{bullets} bullet lines found.",
        "Describe each role in 3 to 5 short bullets that start with an action verb.",
    )

    quantified = len([l for l in lines if re.match(r"^\s*[-•*]", l) and re.search(r"\d", _metric_text(l), re.A)])
    add(
        "metrics", "Quantified results",
        "pass" if quantified >= 3 else "warn" if quantified >= 1 else "fail",
        f"{quantified} bullets include a number.",
        "Add a figure where you can: percentages, team size, time saved, users or revenue.",
    )

    add(
        "length", "Length",
        "pass" if 300 <= word_count <= 900 else "warn",
        f"{word_count} words.",
        "Add detail on your roles and results." if word_count < 300 else "Trim to the most relevant 1 to 2 pages.",
    )

    profile = bool(re.search(r"linkedin\.com|github\.com|portfolio|https?://", text, re.I))
    add(
        "links", "Profile link", "pass" if profile else "warn",
        "A profile or portfolio link was found." if profile else "No LinkedIn, GitHub or portfolio link found.",
        "Add one link as plain text, such as linkedin.com/in/yourname.",
    )

    caps = len([l for l in lines if len(l) > 25 and l == l.upper() and re.search(r"[A-Z]", l)])
    add(
        "caps", "No long all-caps lines", "pass" if caps == 0 else "warn",
        "No long all-caps lines." if caps == 0 else f"{caps} long lines are all capitals.",
        "Keep capitals for short section headings only.",
    )
    return checks


def ats_score(checks: List[dict]) -> int:
    points = sum(1 if c["status"] == "pass" else 0.5 if c["status"] == "warn" else 0 for c in checks)
    return int(points / len(checks) * 100 + 0.5)
