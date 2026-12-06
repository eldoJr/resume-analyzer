"""Resume-to-job matching and scoring.

Every number is computed from the two texts with a documented rule; nothing is random. Each score also returns
the inputs it used, where in the resume the evidence came from, and what the score does not measure, so a person
can check it.

The overall score is a weighted sum of five measures (see WEIGHTS):

  skills      share of the job's skills the resume shows. A skill used in a role or project counts fully;
              a skill that only appears in a Skills list counts 40%.
  semantic    TF-IDF cosine similarity between the two texts, scaled to 0-100.
  experience  how many required skills are used in the work history, scaled by how much of the requested
              years of experience the dated roles cover. Unrelated years earn nothing.
  keywords    share of the job's most frequent non-skill terms that appear in the resume.
  structure   standard sections, sensible length and achievements backed by numbers.

Returned dicts use camelCase keys because they are the API response shape.
"""
from __future__ import annotations

import math
import re
import uuid
from datetime import date, datetime, timezone
from functools import lru_cache
from typing import Dict, Iterable, List, Optional, Set, Tuple

from modules.skills import (
    DATA_DIR,
    all_skills,
    find_skills,
    implied_by,
    job_skills,
    related_skills,
    searched_terms,
    skill_pattern,
    years_required,
)

WEIGHTS = {"skills": 0.40, "semantic": 0.15, "experience": 0.30, "keywords": 0.10, "structure": 0.05}
# A skill that only appears in a skills list, never in a role or project, earns this share of its points.
LISTED_CREDIT = 0.4

SCORING_INFO = [
    ("skills", "Skills compatibility", "Share of the job's skills your resume shows. Skills used in a role count fully; skills only listed count 40%."),
    ("semantic", "Content similarity", "How closely your wording follows the job description."),
    ("experience", "Experience relevance", "Required skills used in your work history, scaled by how much of the requested experience your dated roles cover."),
    ("keywords", "Keyword coverage", "Share of the most frequent job terms (other than skills) that appear in your resume."),
    ("structure", "Resume structure", "Standard sections, length and achievements backed by numbers. Layout only, not writing quality."),
]

# ---------- Text structure ----------
_HEADS = {
    "summary": r"summary|profile|about me|professional summary|objective",
    "experience": r"experience|work experience|employment|work history|professional experience|employment history|career history|relevant experience",
    "internships": r"internships?|internship experience|work placements?|placements?",
    "volunteering": r"volunteer(?:ing)?(?: experience| work)?|community involvement",
    "education": r"education|academic|qualifications",
    "skills": r"skills|technical skills|core skills|competencies",
    "projects": r"projects|selected projects|portfolio|personal projects",
    "certifications": r"certifications?|licenses|courses",
    "other": r"languages|interests",
}
_HEAD_RES = {k: re.compile(rf"^\s*(?:{alts})(?:\s*(?:&|and|/)\s*\w+)?\s*:?\s*$", re.I | re.A) for k, alts in _HEADS.items()}
SECTION_LABELS = {
    "summary": "Professional summary",
    "experience": "Work experience",
    "internships": "Internships",
    "volunteering": "Volunteering",
    "education": "Education",
    "skills": "Skills",
    "projects": "Projects",
    "certifications": "Certifications",
}
CORE_SECTIONS = ["contact", "summary", "experience", "education", "skills"]
# Where skills can be shown being used, and where dated time counts as work.
EVIDENCE_ZONES = ("experience", "internships", "volunteering", "projects")
WORK_ZONES = ("experience", "internships")
KIND_LABEL = {"professional": "Professional role", "internship": "Internship", "project": "Project", "volunteering": "Volunteering"}
_INTERN = re.compile(r"\b(intern|internship|trainee|apprentice|apprenticeship|placement|work experience student)\b", re.I | re.A)

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+", re.A)
_PHONE = re.compile(r"(?<![\w/])\+?\d[\d\s().-]{7,}\d(?![\w/])", re.A)
_BULLET_START = re.compile(r"^\s*[-•*▪·]\s*\S")
_BULLET_STRIP = re.compile(r"^\s*[-•*▪·]\s*")

_MONTHS = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}


class Parsed:
    """The resume split into lines and named sections."""

    def __init__(self, text: str) -> None:
        self.text = text
        self.lines = text.split("\n")
        self.zones: List[str] = ["header"] * len(self.lines)
        current = "header"
        self.headings: Dict[str, int] = {}
        for i, line in enumerate(self.lines):
            key = next((k for k, rx in _HEAD_RES.items() if rx.match(line)), None)
            if key:
                current = key
                self.headings.setdefault(key, i)
                self.zones[i] = "heading"
            else:
                self.zones[i] = current

    def has(self, key: str) -> bool:
        return key in self.headings

    def has_work(self) -> bool:
        return self.has("experience") or self.has("internships")

    def work_heading_line(self) -> Optional[int]:
        found = [self.headings[k] for k in WORK_ZONES if k in self.headings]
        return min(found) if found else None

    def lines_in(self, *keys: str) -> List[Tuple[int, str]]:
        return [(i, l) for i, l in enumerate(self.lines) if self.zones[i] in keys and l.strip()]

    def label_at(self, i: int) -> str:
        z = self.zones[i]
        return SECTION_LABELS.get(z, "Header" if z == "header" else z.title())

    def evidence_lines(self) -> List[Tuple[int, str]]:
        """Lines that show work being done: roles, internships, volunteering and projects. With no work heading,
        everything except lists and education."""
        if self.has_work():
            return self.lines_in(*EVIDENCE_ZONES)
        return [(i, l) for i, l in enumerate(self.lines) if self.zones[i] not in ("skills", "education", "certifications", "heading") and l.strip()]

    def experience_lines(self) -> List[Tuple[int, str]]:
        """Lines used to read dates: the work sections, or without one everything outside Education."""
        if self.has_work():
            return self.lines_in(*WORK_ZONES)
        return [(i, l) for i, l in enumerate(self.lines) if self.zones[i] not in ("education", "certifications", "heading") and l.strip()]


@lru_cache(maxsize=1)
def stopwords() -> Set[str]:
    return set((DATA_DIR / "stopwords.txt").read_text(encoding="utf-8").split())


def _round(v: float) -> int:
    """Round half up (Python's round() rounds half to even)."""
    return int(math.floor(v + 0.5))


def clamp(v: float) -> int:
    return max(0, min(100, _round(v)))


# ---------- Words ----------
_TOKEN = re.compile(r"[a-z][a-z+#]*(?:[.\-/][a-z+#]+)*")
_SUFFIX_REPLACEMENT = {"ations": "at", "ation": "at", "ies": "y"}
_SUFFIXES = ("ations", "ation", "ments", "ment", "ings", "ing", "ions", "ion", "ers", "ies", "ed", "er", "es", "ly", "s")


def stem(w: str) -> str:
    """Light stemming so 'services' matches 'service', 'communicating' matches 'communication' and 'APIs' matches 'API'."""
    if len(w) > 5:
        for suf in _SUFFIXES:
            if w.endswith(suf) and len(w) - len(suf) >= 4:
                # "-ation" becomes "-at" so "communication" and "communicating" share the stem "communicat".
                w = w[: -len(suf)] + _SUFFIX_REPLACEMENT.get(suf, "")
                break
    elif w.endswith("s") and not w.endswith(("ss", "us")) and len(w) > 3:
        w = w[:-1]
    return w[:-1] if len(w) > 5 and w.endswith("e") else w


def word_pairs(text: str) -> List[Tuple[str, str]]:
    """(stem, original word) for every word. Compounds such as "patient-facing" also yield their parts."""
    out: List[Tuple[str, str]] = []
    stop = stopwords()
    for tok in _TOKEN.findall(text.lower()):
        parts = [p for p in re.split(r"[-/]", tok) if len(p) > 2]
        for p in [tok] if len(parts) <= 1 else [tok] + parts:
            if len(p) > 2 and p not in stop:
                out.append((stem(p), p))
    return out


def words(text: str) -> List[str]:
    return [w for w, _ in word_pairs(text)]


def surface_forms(text: str) -> Dict[str, str]:
    """The most common original spelling for each stem in `text`, so results show "service" rather than "servic"."""
    counts: Dict[str, Dict[str, int]] = {}
    for st, orig in word_pairs(text):
        counts.setdefault(st, {})
        counts[st][orig] = counts[st].get(orig, 0) + 1
    return {st: max(forms.items(), key=lambda kv: (kv[1], -len(kv[0])))[0] for st, forms in counts.items()}


def term_freq(tokens: Iterable[str]) -> Dict[str, int]:
    stop = stopwords()
    tf: Dict[str, int] = {}
    for w in tokens:
        if w not in stop:
            tf[w] = tf.get(w, 0) + 1
    return tf


def content_similarity(a: str, b: str) -> Tuple[float, List[str]]:
    """TF-IDF cosine and the shared terms that contributed most. IDF comes from the pair, so shared terms weigh less."""
    ta, tb = term_freq(words(a)), term_freq(words(b))
    dot = na = nb = 0.0
    shared: List[Tuple[float, str]] = []
    for w in set(ta) | set(tb):
        df = (1 if w in ta else 0) + (1 if w in tb else 0)
        idf = math.log(1 + 2 / df)
        x, y = ta.get(w, 0) * idf, tb.get(w, 0) * idf
        dot += x * y
        na += x * x
        nb += y * y
        if w in ta and w in tb and len(w) > 3:
            shared.append((x * y, w))
    sim = dot / math.sqrt(na * nb) if na and nb else 0.0
    names = surface_forms(a + "\n" + b)
    return sim, [names.get(w, w) for _, w in sorted(shared, reverse=True)[:8]]


# ---------- Dates and years ----------
def _date(tag: str) -> str:
    return (
        rf"(?:(?:(?P<{tag}m>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|(?P<{tag}n>0?[1-9]|1[0-2])/)?"
        rf"(?P<{tag}y>(?:19|20)\d{{2}}))"
    )


_RANGE = re.compile(
    rf"\b{_date('s')}\s*(?:-|–|—|to|until|through)\s*(?:{_date('e')}|(?P<now>present|current|now|today|date|ongoing))\b",
    re.I | re.A,
)
_YEAR = re.compile(r"\b(?:19|20)\d{2}\b")


def _month_of(m: "re.Match[str]", tag: str) -> Optional[int]:
    if m.group(f"{tag}m"):
        return _MONTHS[m.group(f"{tag}m").lower()[:3]]
    if m.group(f"{tag}n"):
        return int(m.group(f"{tag}n"))
    return None


def _range_months(m: "re.Match[str]", today: date) -> Tuple[int, int]:
    sm = _month_of(m, "s")
    start = int(m.group("sy")) * 12 + (sm or 1)
    if m.group("now"):
        end = today.year * 12 + today.month + 1
    else:
        em = _month_of(m, "e")
        end = int(m.group("ey")) * 12 + (em or 1) + (1 if em else 0)
    return start, end


def parse_ranges(lines: Iterable[Tuple[int, str]], today: date) -> List[dict]:
    """Date ranges as month intervals. 'Mar 2021 - Present' counts to the current month; '2019 - 2022' counts 3 years."""
    out: List[dict] = []
    for i, line in lines:
        for m in _RANGE.finditer(line):
            start, end = _range_months(m, today)
            if end > start:
                out.append({"line": i, "text": m.group(0), "start": start, "end": end, "years": round((end - start) / 12, 1)})
    return out


def mark_relevant(p: "Parsed", ranges: List[dict], wanted_names: Set[str]) -> None:
    """Flags each dated role as relevant when its own lines (the date line down to the next role or section) use a skill
    the job asks for. Without a work heading every range counts, because roles cannot be told apart reliably."""
    if not wanted_names or not p.has_work():
        for r in ranges:
            r["relevant"] = True
        return
    ordered = sorted(ranges, key=lambda r: r["line"])
    for n, r in enumerate(ordered):
        end = len(p.lines)
        if n + 1 < len(ordered):
            end = ordered[n + 1]["line"]
        for j in range(r["line"] + 1, end):
            if p.zones[j] != p.zones[r["line"]]:
                end = j
                break
        block = "\n".join(p.lines[r["line"] : end])
        r["relevant"] = bool(set(find_skills(block)) & wanted_names)


def merged_years(ranges: List[dict]) -> Optional[float]:
    """Total time covered by the ranges. Overlapping roles are counted once."""
    if not ranges:
        return None
    total, cur_s, cur_e = 0, None, None
    for r in sorted(ranges, key=lambda r: r["start"]):
        if cur_e is None or r["start"] > cur_e:
            if cur_e is not None:
                total += cur_e - cur_s
            cur_s, cur_e = r["start"], r["end"]
        else:
            cur_e = max(cur_e, r["end"])
    total += cur_e - cur_s
    return round(total / 12, 1)


# ---------- Entries: the roles and projects a resume lists ----------
def parse_entries(p: Parsed, today: date) -> List[dict]:
    """Splits the work, internship, volunteering and project sections into entries (one role or project each).

    An entry starts at a line that is not a bullet and that either follows a finished entry or carries a date range.
    Each entry is classed as a professional role, internship, project or volunteering."""
    entries: List[dict] = []
    cur: Optional[dict] = None
    for i, line in enumerate(p.lines):
        zone = p.zones[i]
        if zone not in EVIDENCE_ZONES or not line.strip():
            continue
        bullet = bool(_BULLET_START.match(line))
        m = _RANGE.search(line)
        new = False
        if not bullet:
            if cur is None or cur["zone"] != zone or cur["bullets"] > 0:
                new = True
            elif m and not cur["range"]:
                new = False  # the date belongs to the title line above
            elif zone == "projects" and re.search(r"[.!?]\s*$", cur["lines"][-1]):
                new = True  # a finished sentence is a complete project; a title without a full stop takes the next line as its description
        elif cur is None or cur["zone"] != zone:
            new = True
        if new:
            if cur:
                entries.append(cur)
            cur = {"zone": zone, "start": i, "end": i, "title": _BULLET_STRIP.sub("", line).strip(), "lines": [line], "bullets": 0, "range": None}
        else:
            cur["lines"].append(line)
            cur["end"] = i
        if bullet:
            cur["bullets"] += 1
        if m and cur["range"] is None:
            start, end = _range_months(m, today)
            cur["range"] = {"text": m.group(0), "years": round((end - start) / 12, 1)} if end > start else None
    if cur:
        entries.append(cur)
    for e in entries:
        if e["zone"] == "projects":
            e["kind"] = "project"
        elif e["zone"] == "volunteering":
            e["kind"] = "volunteering"
        elif e["zone"] == "internships" or _INTERN.search(e["title"]):
            e["kind"] = "internship"
        else:
            e["kind"] = "professional"
    return entries


def entry_at(entries: List[dict], i: int) -> Optional[dict]:
    return next((e for e in entries if e["start"] <= i <= e["end"]), None)


# ---------- Contact and achievements ----------
def has_contact(text: str) -> Tuple[bool, bool]:
    """(email found, phone found). Date ranges are removed first so '2019 - 2022' is not read as a phone number."""
    no_dates = _RANGE.sub(" ", text)
    phone = any(len(re.sub(r"\D", "", m.group(0))) >= 9 for m in _PHONE.finditer(no_dates))
    return bool(_EMAIL.search(text)), phone


_URL = re.compile(r"https?://\S+|\b[\w-]+\.(?:com|io|dev|net|org)/\S*", re.I)


def _metric_text(line: str) -> str:
    """The line with dates, emails, links and phone numbers removed, so only real quantities are left."""
    t = _RANGE.sub(" ", line)
    t = _EMAIL.sub(" ", t)
    t = _URL.sub(" ", t)
    t = _YEAR.sub(" ", t)
    return t


def achievement_lines(p: Parsed) -> Tuple[List[str], List[str]]:
    """(bullets that state a quantity, bullets that do not). Falls back to sentences when the resume has no bullets."""
    zone = p.evidence_lines()
    bullets = [_BULLET_STRIP.sub("", l).strip() for _, l in zone if _BULLET_START.match(l)]
    if not bullets:
        text = " ".join(l for _, l in zone)
        bullets = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.split()) >= 6]
    with_n = [b for b in bullets if re.search(r"\d", _metric_text(b)) or re.search(r"\b(?:half|double|doubled|tripled|twice)\b", b, re.I)]
    without = [b for b in bullets if b not in with_n]
    return with_n, without


# ---------- Keywords ----------
def top_keywords(description: str, resume: str, exclude: Set[str]) -> List[dict]:
    jt, rt = term_freq(words(description)), term_freq(words(resume))
    pool = [(w, c) for w, c in jt.items() if len(w) > 3 and w not in exclude and not w.endswith("ly") and "-" not in w]
    pool.sort(key=lambda p: (-p[1], -len(p[0]), p[0]))
    names = surface_forms(description)
    return [{"term": names.get(w, w), "stem": w, "jobCount": c, "resumeCount": rt.get(w, 0)} for w, c in pool[:12]]


def score_label(score: int) -> str:
    return "Strong match" if score >= 80 else "Good match" if score >= 65 else "Partial match" if score >= 50 else "Low match"


def _snippet(line: str, limit: int = 160) -> str:
    line = _BULLET_STRIP.sub("", line).strip()
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


def _job_sentence(description: str, pattern: Optional["re.Pattern[str]"]) -> Optional[str]:
    if pattern is None:
        return None
    for sentence in re.split(r"(?<=[.!?\n])\s+", description):
        if pattern.search(sentence):
            return _snippet(sentence.strip(" -•*"), 200)
    return None


def near_matches(name: str, p: Parsed, limit: int = 2) -> List[dict]:
    """Resume lines that share a word with a skill that was not found, so a person can see whether the skill is really
    absent or just written differently. Lines in work and project sections come first."""
    stop = stopwords()
    tokens = [t.lower() for t in re.findall(r"[A-Za-z][A-Za-z+#]{3,}", name) if t.lower() not in stop]
    if not tokens:
        return []
    found: List[Tuple[int, int, str, str]] = []
    for i, line in enumerate(p.lines):
        if not line.strip() or p.zones[i] == "heading":
            continue
        for tok in tokens:
            if re.search(rf"(?<![\w.#+]){re.escape(tok)}(?![\w#+])", line, re.I | re.A):
                found.append((0 if p.zones[i] in EVIDENCE_ZONES else 1, i, tok, line))
                break
    found.sort()
    return [{"line": _snippet(l), "section": p.label_at(i), "why": f'mentions "{tok}" but not {name}'} for _, i, tok, l in found[:limit]]


# ---------- The analysis ----------
def analyze(resume_text: str, resume_file_name: str, job: dict, analysis_id: Optional[str] = None, today: Optional[date] = None) -> dict:
    analysis_id = analysis_id or str(uuid.uuid4())
    today = today or datetime.now(timezone.utc).date()
    description = job["description"]
    p = Parsed(resume_text)
    ev_lines = p.evidence_lines()
    ev_text = "\n".join(l for _, l in ev_lines)
    entries = parse_entries(p, today)

    # ----- Skills: which job skills the resume shows, and whether it proves them -----
    all_found = find_skills(resume_text)
    used = find_skills(ev_text)
    wanted = job_skills(description)
    wanted_names = {s["name"] for s in wanted}
    weight = lambda s: 1.0 if s["importance"] == "required" else 0.5  # noqa: E731
    matched, missing = [], []
    for s in wanted:
        implier = None if s["name"] in used else implied_by(s["name"], used)
        possible = weight(s)
        if s["name"] not in all_found and implier is None:
            related = [r for r in related_skills(s["name"]) if r in used][:3]
            terms = searched_terms(s["name"])
            missing.append({
                **s,
                "points": 0.0, "possible": possible,
                "searched": terms,
                "nearMatches": near_matches(s["name"], p),
                "relatedShown": related,
                "explanation": f"Scores 0 of {possible:g} points: not found. Searched for {', '.join(terms)}.",
            })
            continue
        pat = skill_pattern(implier or s["name"])
        shown = [(i, l) for i, l in ev_lines if pat and pat.search(l)] if (s["name"] in used or implier) else []
        if not shown:
            shown = [(i, l) for i, l in enumerate(p.lines) if pat and pat.search(l) and p.zones[i] != "heading"]
        demonstrated = s["name"] in used or implier is not None
        evidence = []
        for i, l in shown[:2]:
            e = entry_at(entries, i)
            evidence.append({"line": _snippet(l), "section": p.label_at(i), "entry": _snippet(e["title"], 90) if e and e["title"] != _BULLET_STRIP.sub("", l).strip() else None})
        earned = possible * (1.0 if demonstrated else LISTED_CREDIT)
        where = f"{evidence[0]['section']}" + (f" › {evidence[0]['entry']}" if evidence and evidence[0]["entry"] else "") if evidence else "your resume"
        if implier:
            why = f"Counts in full ({earned:g} of {possible:g} points). {implier} implies {s['name']}, and {implier} is used in {where}."
        elif demonstrated:
            why = f"Counts in full ({earned:g} of {possible:g} points). Used in {where}."
        else:
            why = f"Counts {int(LISTED_CREDIT * 100)}% ({earned:g} of {possible:g} points). Found only in {where}; no role or project mentions it."
        matched.append({
            **s,
            "proof": "demonstrated" if demonstrated else "listed",
            "evidence": evidence,
            "impliedBy": implier,
            "points": round(earned, 2), "possible": possible,
            "explanation": why,
        })
    additional = [n for n in all_found if n not in wanted_names]

    credit = lambda s: 1.0 if s["proof"] == "demonstrated" else LISTED_CREDIT  # noqa: E731
    total_w = sum(weight(s) for s in wanted)
    earned_total = sum(weight(s) * credit(s) for s in matched)
    skills_score = (earned_total / total_w) * 100 if total_w else 50
    required = [s for s in wanted if s["importance"] == "required"]
    required_matched = [s for s in matched if s["importance"] == "required"]
    required_shown = [s for s in required_matched if s["proof"] == "demonstrated"]

    # ----- Content similarity -----
    sim, shared_terms = content_similarity(resume_text, description)
    semantic_score = min(100.0, (sim / 0.45) * 100)

    # ----- Experience -----
    need = years_required(description)
    ranges = parse_ranges(p.experience_lines(), today)
    mark_relevant(p, ranges, wanted_names)
    have = merged_years(ranges)  # all dated time
    have_relevant = (merged_years([r for r in ranges if r["relevant"]]) or 0.0) if ranges else None
    relevance = len(required_shown) / len(required) if required else 0.5
    if need and have_relevant is not None:
        years_ratio = min(1.0, have_relevant / need)
    elif need:
        years_ratio = 0.5
    else:
        years_ratio = 1.0
    experience_score = 100 * relevance * (0.5 + 0.5 * years_ratio)
    relevant_pct = _round(relevance * 100)
    listed_only = [s["name"] for s in required_matched if s["proof"] == "listed"]
    matched_names = {s["name"] for s in matched}
    absent = [s["name"] for s in required if s["name"] not in matched_names]
    shown_names = {s["name"] for s in matched if s["proof"] == "demonstrated"}

    # What each entry (role, internship, project) shows, restricted to skills the job asks for.
    work_items = []
    for e in entries:
        text = "\n".join(e["lines"])
        found = set(find_skills(text))
        found |= {n for n in wanted_names if n not in found and implied_by(n, found)}
        skills_here = [s["name"] for s in wanted if s["name"] in found]
        counts = "skills and years" if e["kind"] in ("professional", "internship") else "skills only"
        work_items.append({
            "kind": e["kind"], "label": KIND_LABEL[e["kind"]], "title": _snippet(e["title"], 100),
            "dates": e["range"]["text"] if e["range"] else None, "years": e["range"]["years"] if e["range"] else None,
            "skills": skills_here, "counts": counts, "relevant": bool(skills_here),
        })
    shown_in: Dict[str, List[str]] = {}
    for w in work_items:
        for n in w["skills"]:
            shown_in.setdefault(n, []).append(f"{w['label']}: {w['title']}")

    reasons: List[str] = []
    if required:
        reasons.append(f"{len(required_shown)} of {len(required)} required skills are used in your work history ({relevant_pct}%).")
    else:
        reasons.append("The job lists no recognisable required skills, so relevance is set to a neutral 50%.")
    if listed_only:
        reasons.append(f"Only listed, never used in a role or project: {', '.join(listed_only)}. Show each in a bullet to count it fully.")
    if absent:
        reasons.append(f"Not found anywhere in your resume: {', '.join(absent)}.")
    if have is not None and wanted:
        reasons.append(f"Your dated roles cover about {have:g} years; about {have_relevant:g} of them involve skills this job asks for.")
    if need and have_relevant is not None:
        reasons.append(f"That is {'enough for' if have_relevant >= need else 'short of'} the {need}+ years asked, so the years factor is {_round(years_ratio * 100)}%.")
    elif need:
        reasons.append(f"The job asks for {need}+ years but no dated roles were found, so the years factor is a neutral 50%. Write dates like \"Mar 2021 - Present\".")
    if not p.has_work():
        reasons.append('No "Experience" or "Internships" heading was found, so the whole resume (outside Skills and Education) was read as your work history.')
    projects = [w for w in work_items if w["kind"] == "project"]
    if projects:
        reasons.append(f"{len(projects)} project(s) were read. Skills used in projects count toward relevance, but projects add no years.")
    policy = [
        "Professional roles and internships count toward both the skills and the years.",
        "Projects and volunteering count toward the skills only, because they are not dated employment.",
        "Dates inside Education are ignored.",
        "A role's years count only if that role's own lines use a skill from the job.",
    ]
    if need:
        experience_note = (
            f"{len(required_shown)} of {len(required)} required skills used in your roles; about {have_relevant:g} of the {need}+ years asked are in relevant roles."
            if have_relevant is not None
            else f"{len(required_shown)} of {len(required)} required skills used in your roles; no dated roles found for the {need}+ years asked."
        )
    else:
        experience_note = f"{len(required_shown)} of {len(required)} required skills used in your roles. No years requirement stated." if required else "No required skills or years found in the job description."

    # ----- Keywords -----
    skill_words: Set[str] = set()
    for s in wanted:
        skill_words.update(words(s["name"]))
    skill_words.update(words(job.get("company", "")))
    skill_words.update(words(job.get("title", "")))
    keywords = top_keywords(description, resume_text, skill_words)
    resume_tokens: Dict[str, str] = {}
    for line in p.lines:
        for w in set(words(line)):
            resume_tokens.setdefault(w, line)
    for k in keywords:
        k["evidence"] = _snippet(resume_tokens[k["stem"]]) if k["resumeCount"] and k["stem"] in resume_tokens else None
        k["searched"] = f"{k['stem']}…"
        k["lowSignal"] = k["jobCount"] == 1
        del k["stem"]
    covered = len([k for k in keywords if k["resumeCount"] > 0])
    keyword_score = (covered / len(keywords)) * 100 if keywords else 50

    # ----- Structure -----
    email, phone = has_contact(resume_text)
    contact_line = next((l for l in p.lines if _EMAIL.search(l)), None)
    sections = []
    for key in CORE_SECTIONS:
        if key == "contact":
            present, line, name = (email or phone), (_snippet(contact_line) if contact_line else None), "Contact details"
        elif key == "experience":
            at = p.work_heading_line()
            present, line, name = at is not None, (p.lines[at].strip() if at is not None else None), SECTION_LABELS["experience"]
        else:
            present, line, name = p.has(key), (p.lines[p.headings[key]].strip() if p.has(key) else None), SECTION_LABELS[key]
        sections.append({"name": name, "present": bool(present), "evidence": line, "optional": False})
    for key in ("projects", "certifications", "internships", "volunteering"):
        if key in ("internships", "volunteering") and not p.has(key):
            continue
        sections.append({"name": SECTION_LABELS[key], "present": p.has(key), "evidence": p.lines[p.headings[key]].strip() if p.has(key) else None, "optional": True})
    core = [s for s in sections if not s["optional"]]
    present_count = len([s for s in core if s["present"]])
    section_ratio = present_count / len(core)
    with_numbers, without_numbers = achievement_lines(p)
    quantified = len(with_numbers)
    word_count = len(resume_text.split())
    length_ok = 1 if 180 <= word_count <= 1100 else 0.6 if word_count >= 120 else 0.3
    structure_score = section_ratio * 60 + length_ok * 20 + min(1, quantified / 4) * 20
    missing_core = [s["name"] for s in core if not s["present"]]

    def comp(key: str, label: str, score: float, note: str, method: str, inputs: List[dict], limits: str, criteria: Optional[List[dict]] = None) -> dict:
        s = clamp(score)
        return {
            "key": key, "label": label, "weight": WEIGHTS[key], "score": s, "points": round(s * WEIGHTS[key], 1),
            "note": note, "method": method, "inputs": inputs, "limits": limits, "criteria": criteria or [],
        }

    breakdown = [
        comp(
            "skills", "Skills compatibility", skills_score,
            f"{len(matched)} of {len(wanted)} skills from the job appear in your resume." if wanted else "The job description lists no recognisable skills.",
            "Each skill in the job counts 1 point if required and 0.5 if nice to have. You earn all of it when the skill is used in a role or project, "
            "and 40% when it only appears in a skills list. Score = points earned / points available.",
            [
                {"label": "Points available", "value": f"{total_w:g}"},
                {"label": "Points earned", "value": f"{earned_total:g}"},
                {"label": "Used in a role or project", "value": str(len([s for s in matched if s['proof'] == 'demonstrated']))},
                {"label": "Only listed", "value": str(len([s for s in matched if s['proof'] == 'listed']))},
                {"label": "Not found", "value": str(len(missing))},
            ],
            f"Looks for {len(all_skills())} skills in a fixed dictionary, by name and known spellings. A skill outside the dictionary is not counted either way, "
            "and a match shows the skill is named, not how well you used it.",
        ),
        comp(
            "semantic", "Content similarity", semantic_score,
            "How closely the language of your resume follows the job description.",
            "A TF-IDF cosine similarity between the two texts (shared rare words count more). Related documents usually score 0.1 to 0.5, "
            "so the value is divided by 0.45 and capped at 100.",
            [{"label": "Cosine similarity", "value": f"{sim:.2f}"}, {"label": "Strongest shared terms", "value": ", ".join(shared_terms) or "none"}],
            "Compares words, not meaning, so it rewards using the job's wording and can be raised by copying it. Treat it as supporting evidence only.",
        ),
        comp(
            "experience", "Experience relevance", experience_score, experience_note,
            "Score = relevance x (50% + 50% x years factor). Relevance is the share of required skills used in your work history. "
            "The years factor is years in roles that use skills from this job / years asked, up to 100%. Unrelated roles add nothing.",
            [
                {"label": "Relevance", "value": f"{relevant_pct}%"},
                {"label": "Dated years (all roles)", "value": f"{have:g}" if have is not None else "none"},
                {"label": "Years in relevant roles", "value": f"{have_relevant:g}" if have_relevant is not None else "none"},
                {"label": "Years asked", "value": f"{need}+" if need else "not stated"},
                {"label": "Years factor", "value": f"{_round(years_ratio * 100)}%"},
            ],
            "Reads dates and the skills named in each role, internship and project. It cannot judge seniority, scope or the quality of the work.",
            [
                {"label": "Required skills used in your work", "earned": relevant_pct, "possible": 100, "detail": f"{len(required_shown)} of {len(required)}" if required else "no required skills in the job"},
                {"label": "Relevant years against years asked", "earned": _round(years_ratio * 100), "possible": 100, "detail": (f"{have_relevant:g} of {need}+" if need and have_relevant is not None else "not stated or no dates found")},
            ],
        ),
        comp(
            "keywords", "Keyword coverage", keyword_score,
            f"{covered} of {len(keywords)} key terms from the job appear in your resume.",
            "The job's most frequent words that are not skills, company or job title, matched after light stemming. Skills are scored separately, so "
            "they never appear here. Score = terms found / terms checked.",
            [{"label": "Terms checked", "value": str(len(keywords))}, {"label": "Terms found", "value": str(covered)}, {"label": "Terms that appear once in the job", "value": str(len([k for k in keywords if k['lowSignal']]))}],
            "Frequent words are not always important ones, and a term appearing once in the job is a weak signal. This is the noisiest of the five measures.",
        ),
        comp(
            "structure", "Resume structure", structure_score,
            f"{present_count} of {len(core)} core sections, {word_count} words, {quantified} bullets with numbers.",
            "60 points for the five core sections (contact, summary, experience, education, skills), 20 for a length of 180 to 1,100 words, "
            "and 20 for up to 4 achievement bullets that state a quantity.",
            [
                {"label": "Core sections", "value": f"{present_count} of {len(core)}"},
                {"label": "Words", "value": str(word_count)},
                {"label": "Bullets with numbers", "value": str(quantified)},
            ],
            "Checks only these three layout criteria. A score of 100 means they are all met. It does not judge how well the resume is written, "
            "whether the claims are accurate, or how strong the achievements are.",
            [
                {"label": "Core sections present", "earned": round(section_ratio * 60), "possible": 60, "detail": f"{present_count} of {len(core)}" + (f"; missing {', '.join(missing_core)}" if missing_core else "")},
                {"label": "Length", "earned": round(length_ok * 20), "possible": 20, "detail": f"{word_count} words (180 to 1,100 earns full marks)"},
                {"label": "Bullets that state a number", "earned": round(min(1, quantified / 4) * 20), "possible": 20, "detail": f"{quantified} (4 earns full marks)"},
            ],
        ),
    ]
    overall = clamp(sum(c["score"] * c["weight"] for c in breakdown))

    # ----- Strengths and gaps -----
    strengths: List[str] = []
    gaps: List[str] = []
    if required and len(required_shown) / len(required) >= 0.7:
        strengths.append(f"Uses {len(required_shown)} of {len(required)} required skills in your work, including {', '.join(s['name'] for s in required_shown[:3])}.")
    if need and have_relevant is not None and have_relevant >= need:
        strengths.append(f"Relevant dated experience (about {have_relevant:g} years) meets the {need}+ year requirement.")
    if quantified >= 4:
        strengths.append(f"{quantified} achievements are backed by numbers, which makes impact easy to judge.")
    if section_ratio >= 0.85:
        strengths.append("All the core sections recruiters expect are present and easy to find.")
    if len(additional) >= 3:
        strengths.append(f"Brings extra skills the role doesn't ask for: {', '.join(additional[:3])}.")
    missing_required = [s for s in missing if s["importance"] == "required"]
    if missing_required:
        gaps.append(f"Required skills not found: {', '.join(s['name'] for s in missing_required)}.")
    if listed_only:
        gaps.append(f"Listed but never used in a role or project: {', '.join(listed_only)}.")
    if need and have_relevant is not None and have_relevant < need:
        gaps.append(f"About {have_relevant:g} years in relevant roles found, the role asks for {need}+.")
    if quantified < 3:
        gaps.append("Few achievements include numbers, so the impact of your work is hard to judge.")
    for s in core:
        if not s["present"]:
            gaps.append(f'No "{s["name"]}" section was detected.')
    if keywords and covered / len(keywords) < 0.5:
        terms = '", "'.join(k["term"] for k in [k for k in keywords if not k["resumeCount"]][:3])
        gaps.append(f'Key terms like "{terms}" are missing.')

    # ----- Recommendations: each one points at the exact job text or resume line that caused it -----
    recs: List[dict] = []

    def add(priority: str, area: str, title: str, detail: str, *, job_quote: Optional[str] = None, resume_line: Optional[str] = None, gain: Optional[int] = None) -> None:
        recs.append({
            "id": f"{analysis_id}-r{len(recs) + 1}", "priority": priority, "area": area, "title": title, "detail": detail,
            "jobQuote": job_quote, "resumeLine": resume_line, "estimatedGain": gain,
        })

    skill_gain = lambda s, c: int(round((weight(s) * c / total_w) * 100 * WEIGHTS["skills"])) if total_w else 0  # noqa: E731
    for s in missing_required[:4]:
        quote = _job_sentence(description, skill_pattern(s["name"]))
        near = s["relatedShown"][0] if s["relatedShown"] else None
        line = None
        if near:
            pat = skill_pattern(near)
            line = next((_snippet(l) for _, l in ev_lines if pat and pat.search(l)), None)
        detail = f"{s['name']} is required and does not appear in your resume."
        if s["nearMatches"]:
            detail += f" The closest text we found: \"{s['nearMatches'][0]['line']}\" ({s['nearMatches'][0]['why']}). If that is the same thing, name {s['name']} explicitly."
        elif line:
            detail += f" You already show {near}, so if you have used {s['name']} alongside it, add it to that bullet."
        else:
            detail += " If you have used it, name it in a project or role and say what you built. If not, a small project or course before applying would close the gap."
        add("high", "Skills", f"Show your {s['name']} experience", detail, job_quote=quote, resume_line=line, gain=skill_gain(s, 1.0))
    for s in [m for m in matched if m["proof"] == "listed" and m["importance"] == "required"][:3]:
        pat = skill_pattern(s["name"])
        near = next((r for r in related_skills(s["name"]) if r in shown_names), None)
        line = None
        if near:
            npat = skill_pattern(near)
            line = next((_snippet(l) for _, l in ev_lines if npat and npat.search(l)), None)
        listed_in = s["evidence"][0]["section"] if s["evidence"] else "your skills list"
        add(
            "high", "Skills", f"Prove {s['name']} in a bullet, not just a list",
            f"{s['name']} appears only in {listed_in}, so it earns only {int(LISTED_CREDIT * 100)}% credit. Add one bullet saying what you built or improved with it.",
            job_quote=_job_sentence(description, pat), resume_line=line, gain=skill_gain(s, 1 - LISTED_CREDIT),
        )
    if without_numbers and quantified < 4:
        picks = without_numbers[:3]
        hints = []
        for b in picks:
            low = b.lower()
            hint = "request volume, latency or uptime" if re.search(r"\b(api|service|backend|server)\b", low) else "team size or people supported" if re.search(r"\b(team|mentor|led|manag)", low) else "time or cost saved" if re.search(r"\b(automat|pipeline|deploy|process|migrat)", low) else "users, customers or revenue affected"
            hints.append(f'"{_snippet(b, 90)}" (try: {hint})')
        add(
            "high", "Impact", "Add a number to these bullets",
            f"{len(without_numbers)} of your bullets state no quantity. Start with: " + "; ".join(hints) + ". Use figures you can stand behind in an interview.",
            resume_line=_snippet(picks[0]), gain=int(round(min(4, 4 - quantified) / 4 * 20 * WEIGHTS["structure"])) or None,
        )
    if not any(s["name"] == "Professional summary" and s["present"] for s in sections):
        top_names = [s["name"] for s in matched if s["proof"] == "demonstrated"][:3]
        draft = f"{job.get('title') or 'Professional'} with " + (f"{int(have)}+ years of " if have and have >= 1 else "") + "experience" + (f" in {', '.join(top_names)}" if top_names else "") + "."
        add("medium", "Summary", "Open with a short professional summary", f"Two or three lines under a \"Summary\" heading. A starting point from your own resume: \"{draft}\"", gain=2)
    for s in [m for m in missing if m["importance"] == "preferred"][:2]:
        add("medium", "Skills", f"Mention {s['name']} if you have used it", f"{s['name']} is listed as a plus. A single line in a relevant project is enough to be recognised.", job_quote=_job_sentence(description, skill_pattern(s["name"])), gain=skill_gain(s, 1.0))
    missing_terms = [k for k in keywords if not k["resumeCount"]][:4]
    if len(missing_terms) >= 2:
        first = missing_terms[0]
        quote = next((_snippet(x.strip(" -•*"), 200) for x in re.split(r"(?<=[.!?\n])\s+", description) if first["term"][:5] in x.lower()), None)
        add(
            "medium", "Keywords", "Mirror the language of the job description",
            f"Terms like {', '.join(chr(34) + k['term'] + chr(34) for k in missing_terms)} appear in the job but not in your resume. Where they describe work you have done, use the same words.",
            job_quote=quote, gain=int(round(len(missing_terms) / max(1, len(keywords)) * 100 * WEIGHTS["keywords"])),
        )
    if need and have_relevant is None:
        add("medium", "Experience", "Add dates to your roles", f"The job asks for {need}+ years but no dated roles were found. Write each role's dates as \"Mar 2021 - Present\" so the experience can be counted.", gain=int(round(0.5 * relevance * 50 * WEIGHTS["experience"])) or None)
    elif need and have_relevant is not None and have_relevant < need:
        add("medium", "Experience", "Make your relevant years visible", f"About {have_relevant:g} of the {need}+ years asked are in roles that use this job's skills. If you have earlier relevant work, internships or freelance projects, add them with dates, and name the skills used in each role.", gain=None)
    if word_count > 1100:
        add("low", "Length", "Tighten the resume", f"At {word_count} words, the resume is long. Cut older or unrelated roles to one line each.")
    elif word_count < 180:
        add("low", "Length", "Add more detail", f"At {word_count} words, there is little for a recruiter to assess. Expand your most relevant roles and projects.")
    if not p.has("certifications"):
        add("low", "Credentials", "List relevant certifications", "If you hold certifications or completed courses related to this role, add a short section for them.")

    return {
        "id": analysis_id,
        "createdAt": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "resumeFileName": resume_file_name,
        "job": {"title": job.get("title", ""), "company": job.get("company", ""), "description": description},
        "overall": overall,
        "breakdown": breakdown,
        "skills": {"matched": matched, "missing": missing, "additional": additional},
        "keywords": keywords,
        "sections": sections,
        "strengths": strengths,
        "gaps": gaps,
        "recommendations": recs,
        "resumeText": resume_text,
        "stats": {"words": word_count, "quantifiedBullets": quantified, "yearsFound": have, "yearsRequired": need},
        "experience": {
            "relevance": relevant_pct,
            "yearsFound": have,
            "yearsRelevant": have_relevant,
            "yearsAsked": need,
            "yearsFactor": _round(years_ratio * 100),
            "ranges": [{"text": r["text"], "years": r["years"], "relevant": r["relevant"]} for r in sorted(ranges, key=lambda r: r["line"])],
            "requiredSkills": [
                {
                    "name": s["name"],
                    "status": "demonstrated" if s["name"] in shown_names else "listed" if s["name"] in matched_names else "missing",
                    "shownIn": shown_in.get(s["name"], [])[:3],
                }
                for s in required
            ],
            "workItems": work_items,
            "policy": policy,
            "reasons": reasons,
        },
        "quantifiedLines": [_snippet(b) for b in with_numbers[:8]],
        "unquantifiedLines": [_snippet(b) for b in without_numbers[:8]],
    }
