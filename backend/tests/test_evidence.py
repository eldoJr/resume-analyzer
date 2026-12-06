"""The explanations: every score says where it came from, and every missing skill shows what was searched for."""
from __future__ import annotations

from datetime import date

from modules.matching import Parsed, analyze, parse_entries
from modules.skills import find_skills

TODAY = date(2026, 6, 1)


def run(resume: str, description: str) -> dict:
    return analyze(resume, "r.txt", {"title": "Engineer", "company": "Acme", "description": description}, "t", today=TODAY)


# ---------- Detection: genuinely missing, or written differently? ----------
def test_distinctive_spellings_of_ambiguous_skills_are_found():
    for text, skill in [
        ("built servers with expressjs", "Express"),
        ("used express.js routers", "Express"),
        ("Node and Express backend", "Express"),
        ("spring boot services", "Spring"),
        ("RESTful web services", "REST APIs"),
        ("REST endpoints for billing", "REST APIs"),
    ]:
        assert skill in find_skills(text), text
    assert "Express" not in find_skills("I express ideas clearly")


def test_a_missing_skill_lists_what_was_searched_for():
    a = run("Experience\n- Built APIs for reporting.\n", "You need REST APIs and Django.")
    rest = next(s for s in a["skills"]["missing"] if s["name"] == "REST APIs")
    assert "REST" in rest["searched"] and "RESTful" in rest["searched"] and "REST APIs" in rest["searched"]
    assert "Searched for" in rest["explanation"] and rest["points"] == 0 and rest["possible"] == 1


def test_a_missing_skill_shows_the_closest_text_so_a_person_can_judge():
    a = run("Experience\n- Built APIs for reporting.\n- Wrote documentation.\n", "You need REST APIs.")
    rest = a["skills"]["missing"][0]
    assert rest["nearMatches"][0] == {"line": "Built APIs for reporting.", "section": "Work experience", "why": 'mentions "apis" but not REST APIs'}


def test_a_skill_that_is_really_absent_has_no_near_match():
    a = run("Experience\n- Cooked meals.\n", "You need Django.")
    assert a["skills"]["missing"][0]["nearMatches"] == []


def test_related_skills_shown_are_reported():
    a = run("Experience\n- Built Flask services for 40 clients.\n", "You need Django.")
    assert a["skills"]["missing"][0]["relatedShown"][:1] == ["Python"] or "Flask" in a["skills"]["missing"][0]["relatedShown"]


# ---------- Per-skill explanation ----------
def test_matched_skills_explain_their_points_and_entry():
    resume = "Experience\nDeveloper, Acme — 2024 – 2026\n- Built a React app used by 500 people.\n\nSkills\nPython\n"
    a = run(resume, "You need Python and React.")
    react = next(s for s in a["skills"]["matched"] if s["name"] == "React")
    python = next(s for s in a["skills"]["matched"] if s["name"] == "Python")
    assert react["evidence"][0]["entry"] == "Developer, Acme — 2024 – 2026"
    assert react["explanation"].startswith("Counts in full (1 of 1 points). Used in Work experience › Developer, Acme")
    assert python["points"] == 0.4 and python["possible"] == 1
    assert python["explanation"].startswith("Counts 40% (0.4 of 1 points). Found only in Skills")


# ---------- Projects, internships, professional roles ----------
STUDENT = (
    "Sam Rivera\nsam@example.com\n\nInternships\nSoftware Intern, Pixel Forge — Jul 2024 – Jul 2025\n- Built a React dashboard used by 40 people.\n\n"
    "Projects\nHabit tracker in Node.js with 200 weekly users.\n\nEducation\nBSc Computer Science — 2021 – 2024\n"
)
STUDENT_JOB = "You need React and Node.js. 1+ years."


def test_an_internships_heading_is_recognised_as_work():
    p = Parsed(STUDENT)
    assert p.has("internships") and p.has_work()
    a = run(STUDENT, STUDENT_JOB)
    work = next(s for s in a["sections"] if s["name"] == "Work experience")
    assert work["present"] and work["evidence"] == "Internships"
    assert any(s["name"] == "Internships" and s["optional"] for s in a["sections"])


def test_internship_years_count_and_projects_add_skills_only():
    a = run(STUDENT, STUDENT_JOB)
    ex = a["experience"]
    assert ex["yearsFound"] == 1.1 and ex["yearsRelevant"] == 1.1  # Jul 2024 to Jul 2025 inclusive = 13 months
    kinds = {w["kind"]: w for w in ex["workItems"]}
    assert kinds["internship"]["counts"] == "skills and years" and kinds["internship"]["skills"] == ["React"]
    assert kinds["project"]["counts"] == "skills only" and kinds["project"]["skills"] == ["Node.js"]
    assert kinds["project"]["years"] is None
    status = {r["name"]: r for r in ex["requiredSkills"]}
    assert status["Node.js"]["status"] == "demonstrated" and status["Node.js"]["shownIn"] == ["Project: Habit tracker in Node.js with 200 weekly users."]
    assert any("project" in r.lower() and "no years" in r.lower() for r in ex["reasons"])


def test_a_role_titled_intern_under_experience_is_an_internship():
    text = "Experience\nSoftware Engineering Intern, Acme — 2024 – 2025\n- Built React pages for 10 teams.\nDeveloper, Beta — 2025 – 2026\n- Built React apps.\n"
    kinds = [e["kind"] for e in parse_entries(Parsed(text), TODAY)]
    assert kinds == ["internship", "professional"]


def test_entries_split_roles_and_projects():
    text = "Experience\nA, Acme — 2020 – 2022\n- one\n- two\nB, Beta — 2022 – 2024\n- three\n\nProjects\nTool one in Python.\nTool two in Go.\n"
    entries = parse_entries(Parsed(text), TODAY)
    assert [(e["kind"], e["title"]) for e in entries] == [
        ("professional", "A, Acme — 2020 – 2022"),
        ("professional", "B, Beta — 2022 – 2024"),
        ("project", "Tool one in Python."),
        ("project", "Tool two in Go."),
    ]


# ---------- What each score does not measure ----------
def test_every_score_states_its_limits_and_structure_lists_its_criteria():
    a = run("Experience\n- Built a React app used by 500 people.\n", "You need React.")
    assert all(b["limits"] for b in a["breakdown"])
    structure = next(b for b in a["breakdown"] if b["key"] == "structure")
    assert "does not judge how well the resume is written" in structure["limits"]
    assert [c["possible"] for c in structure["criteria"]] == [60, 20, 20]
    assert abs(sum(c["earned"] for c in structure["criteria"]) - structure["score"]) <= 1.5


def test_a_perfect_structure_score_names_exactly_what_was_met():
    text = (
        "Jane Doe\njane@example.com\n\nSummary\n" + "lorem ipsum " * 90 + "\n\nExperience\nDeveloper, Acme — 2020 – 2024\n- Cut latency by 40%.\n- Served 200000 users.\n"
        "- Reduced cost by $5000.\n- Led 4 engineers.\n\nEducation\nBSc — 2016 – 2020\n\nSkills\nPython\n"
    )
    structure = next(b for b in run(text, "x")["breakdown"] if b["key"] == "structure")
    assert structure["score"] == 100
    assert [c["earned"] for c in structure["criteria"]] == [60, 20, 20]


# ---------- Keywords ----------
def test_keywords_are_never_skills_and_flag_weak_signals():
    a = run("Experience\n- Built things.\n", "We need Node.js, Express, Django and REST APIs. You will build services, own deployment pipelines and mentor engineers.")
    terms = {k["term"] for k in a["keywords"]}
    assert not terms & {"node", "express", "django", "rest", "apis"}
    assert all(k["lowSignal"] == (k["jobCount"] == 1) and k["searched"].endswith("…") for k in a["keywords"])
    assert a["breakdown"][3]["limits"].startswith("Frequent words are not always important ones")
