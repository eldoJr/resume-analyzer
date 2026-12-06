"""Verifies the five scores against values worked out by hand, then checks that the weights behave sensibly
across very different resumes.

Hand-computed expectations are explained in the comments so a reader can redo the arithmetic.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from modules.matching import (
    WEIGHTS,
    Parsed,
    achievement_lines,
    analyze,
    clamp,
    has_contact,
    merged_years,
    parse_ranges,
    stem,
    top_keywords,
)
from modules.skills import find_skills

TODAY = date(2026, 6, 1)
TESTS = Path(__file__).parent
JOBS = [c["job"] for c in json.loads((TESTS / "golden" / "cases.json").read_text(encoding="utf-8"))["cases"]]
RESUMES = {p.stem: p.read_text(encoding="utf-8") for p in sorted((TESTS / "fixtures" / "resumes").glob("*.txt"))}


def run(resume: str, description: str) -> dict:
    return analyze(resume, "r.txt", {"title": "Engineer", "company": "Acme", "description": description}, "t", today=TODAY)


def score(a: dict, key: str) -> int:
    return next(b["score"] for b in a["breakdown"] if b["key"] == key)


def years(text: str) -> float:
    return merged_years(parse_ranges(Parsed(text).experience_lines(), TODAY))


# ---------- Dates and years ----------
def test_years_with_months_count_the_end_month():
    # Mar 2021 to Jun 2023 inclusive: 12 + 12 + 3 + 1 = 28 months = 2.33 years
    assert years("Mar 2021 - Jun 2023") == 2.3


def test_years_with_only_years():
    assert years("2019 - 2022") == 3.0


def test_overlapping_roles_are_counted_once():
    assert years("2019 - 2023\n2020 - 2022") == 4.0


def test_present_counts_to_the_current_month():
    # Mar 2021 to Jun 2026 inclusive: 5 * 12 + 3 + 1 = 64 months = 5.33 years
    assert years("Mar 2021 - Present") == 5.3


def test_other_ways_of_writing_dates():
    assert years("March 2019 until now") == 7.3  # Mar 2019 to Jun 2026 inclusive = 88 months
    assert years("03/2020 - 06/2021") == 1.3  # 16 months
    assert years("2016 to 2019") == 3.0


def test_no_dates_means_unknown_not_zero():
    assert years("Worked at Acme as a developer") is None


def test_education_dates_are_not_experience():
    text = "Experience\nDeveloper, Acme — 2022 – 2024\nEducation\nBSc — 2015 – 2019\n"
    assert years(text) == 2.0


# ---------- Contact, sections, achievements ----------
def test_a_date_range_is_not_a_phone_number():
    assert has_contact("Engineer at Acme, 2019 - 2022") == (False, False)
    assert has_contact("jane@example.com +44 20 7946 0958") == (True, True)
    assert has_contact("+44 7700 900123") == (False, True)


def test_section_headings_must_be_headings():
    assert not Parsed("Education technology startup founder").has("education")
    assert not Parsed("Skills gap analysis for hiring").has("skills")
    assert Parsed("WORK EXPERIENCE:").has("experience")
    assert Parsed("Skills & Tools").has("skills")


def test_only_real_quantities_count_as_achievements():
    text = (
        "Jane Doe\njane@example.com · +44 20 7946 0958\n\n"
        "Experience\nEngineer, Acme — 2019 – 2022\n- Cut latency by 45% across 3 services.\n- Built dashboards for the team.\n\n"
        "Education\nBSc, University of Leeds — 2015 – 2019\n"
    )
    with_n, without = achievement_lines(Parsed(text))
    assert with_n == ["Cut latency by 45% across 3 services."]
    assert without == ["Built dashboards for the team."]


# ---------- Skills extraction ----------
def test_ordinary_words_are_not_skills():
    assert find_skills("I excel at teamwork and express ideas clearly, in spring and summer.") == {}
    # Known limit: a capitalised "Spring" at the start of a sentence cannot be told apart from the framework.
    assert {"Excel", "Express", "Spring"} <= set(find_skills("Excel macros, Express.js and Spring Boot"))


def test_stemming_joins_word_forms():
    assert stem("communication") == stem("communicating")
    assert stem("services") == stem("service")
    assert stem("automation") == stem("automated")


# ---------- Score 1: skills ----------
SKILLS_RESUME = "Jane Doe\njane@example.com\n\nExperience\n- Built a React app used by 500 people.\n\nSkills\nPython, JavaScript\n"
SKILLS_JOB = "We need Python and React. Docker is a plus."


def test_skills_score_by_hand():
    # Points available: Python 1 + React 1 + Docker (nice to have) 0.5 = 2.5
    # Earned: React is used in a role = 1.0; Python is only in the Skills list = 0.4; Docker is absent = 0
    # 1.4 / 2.5 = 56%
    a = run(SKILLS_RESUME, SKILLS_JOB)
    assert score(a, "skills") == 56
    inputs = {i["label"]: i["value"] for i in next(b for b in a["breakdown"] if b["key"] == "skills")["inputs"]}
    assert inputs["Points available"] == "2.5" and inputs["Points earned"] == "1.4"
    proofs = {s["name"]: s["proof"] for s in a["skills"]["matched"]}
    assert proofs == {"React": "demonstrated", "Python": "listed"}
    assert [s["name"] for s in a["skills"]["missing"]] == ["Docker"]


def test_a_framework_implies_its_language():
    a = run("Experience\n- Built Django services for 40 clients.\n", "You need Python.")
    only = a["skills"]["matched"][0]
    assert (only["name"], only["proof"], only["impliedBy"]) == ("Python", "demonstrated", "Django")


def test_evidence_points_at_the_resume_line():
    a = run(SKILLS_RESUME, SKILLS_JOB)
    react = next(s for s in a["skills"]["matched"] if s["name"] == "React")
    assert react["evidence"][0] == {"line": "Built a React app used by 500 people.", "section": "Work experience", "entry": None}


# ---------- Score 2: content similarity ----------
def test_similarity_is_cosine_scaled_by_045():
    a = run(RESUMES["strong"], JOBS[0]["description"])
    cos = float(next(i["value"] for i in a["breakdown"][1]["inputs"] if i["label"] == "Cosine similarity"))
    assert abs(score(a, "semantic") - min(100, cos / 0.45 * 100)) <= 1.5  # cos is shown rounded to 2 places
    assert score(run("Chef\n- Cooked meals.\n", JOBS[0]["description"]), "semantic") < 15
    assert score(run(JOBS[0]["description"], JOBS[0]["description"]), "semantic") == 100  # identical text


# ---------- Score 3: experience ----------
EXP_JOB = "Senior role with 4+ years of experience. You need Python and React."
EXP_RESUME = (
    "Jane Doe\njane@example.com\n\nExperience\nDeveloper, Acme — 2024 – 2026\n- Built a React app used by 500 people.\n\nSkills\nPython\n"
)


def test_experience_score_by_hand():
    # Relevance: React is used in a role, Python is only listed -> 1 of 2 required = 0.5
    # Years: the one dated role (2024 - 2026) is 2.0 years and mentions React -> 2.0 / 4 = 0.5
    # Score = 100 x 0.5 x (0.5 + 0.5 x 0.5) = 37.5 -> 38
    a = run(EXP_RESUME, EXP_JOB)
    assert score(a, "experience") == 38
    ex = a["experience"]
    assert (ex["relevance"], ex["yearsFound"], ex["yearsRelevant"], ex["yearsAsked"], ex["yearsFactor"]) == (50, 2.0, 2.0, 4, 50)
    assert any("Only listed" in r and "Python" in r for r in ex["reasons"])


def test_unrelated_years_add_nothing():
    with_barista = EXP_RESUME.replace(
        "Experience\n", "Experience\nBarista, Cafe — 2010 – 2020\n- Served customers.\nDeveloper, Acme — 2024 – 2026\n- Wrote Python services.\n"
    ).replace("- Built a React", "- Built a React", 1)
    plain = EXP_RESUME.replace("Experience\n", "Experience\n").replace("Developer, Acme", "Developer, Acme")
    a, b = run(with_barista, EXP_JOB), run(plain, EXP_JOB)
    assert a["experience"]["yearsFound"] > a["experience"]["yearsRelevant"]  # ten extra dated years exist...
    barista = next(r for r in a["experience"]["ranges"] if "2010" in r["text"])
    assert barista["relevant"] is False  # ...but they are not counted
    assert a["experience"]["yearsRelevant"] == 2.0 and b["experience"]["yearsRelevant"] == 2.0


def test_long_unrelated_career_scores_zero_experience():
    a = run("Experience\nBarista, Cafe — 2005 – 2025\n- Served customers.\n\nSkills\nPython\n", "5+ years. You need Python.")
    assert score(a, "experience") == 0


def test_missing_dates_give_a_neutral_years_factor_and_say_so():
    a = run("Experience\n- Built a React app used by 500 people.\n", "4+ years. You need React.")
    assert a["experience"]["yearsFactor"] == 50 and score(a, "experience") == 75  # 100 x 1.0 x (0.5 + 0.25)
    assert any("no dated roles" in r for r in a["experience"]["reasons"])


# ---------- Score 4: keywords ----------
def test_keywords_match_across_word_forms():
    kws = top_keywords("communicating communicating deployment", "Strong communication skills", set())
    assert {k["term"]: k["resumeCount"] for k in kws}["communicating"] == 1


def test_keyword_score_is_terms_found_over_terms_checked():
    a = run(RESUMES["strong"], JOBS[0]["description"])
    found = len([k for k in a["keywords"] if k["resumeCount"] > 0])
    assert score(a, "keywords") == clamp(found / len(a["keywords"]) * 100)
    assert all(k["term"] and "stem" not in k for k in a["keywords"])


# ---------- Score 5: structure ----------
def structured(*, education=True, filler=90, numbers=4) -> str:
    bullets = ["Cut latency by 40% across 3 services.", "Served 200000 users.", "Reduced cost by $5000.", "Led 4 engineers."][:numbers]
    lines = ["Jane Doe", "jane@example.com · +44 20 7946 0958", "", "Summary", "lorem ipsum " * filler, "", "Experience", "Developer, Acme — 2020 – 2024"]
    lines += [f"- {b}" for b in bullets] + [""]
    if education:
        lines += ["Education", "BSc, University — 2016 – 2020", ""]
    return "\n".join(lines + ["Skills", "Python"])


def test_structure_score_by_hand():
    # 5 of 5 core sections = 60; 180 to 1,100 words = 20; 4 bullets with numbers = 20  -> 100
    assert score(run(structured(), "x"), "structure") == 100
    # Without Education: 4/5 x 60 = 48, plus 20 and 20 -> 88
    assert score(run(structured(education=False), "x"), "structure") == 88
    # Short resume (under 120 words): length factor 0.3 x 20 = 6 -> 60 + 6 + 20 = 86
    assert score(run(structured(filler=2), "x"), "structure") == 86
    # Two numbers: 2/4 x 20 = 10 -> 60 + 20 + 10 = 90
    assert score(run(structured(numbers=2), "x"), "structure") == 90


def test_optional_sections_do_not_change_the_structure_score():
    with_projects = structured() + "\n\nProjects\nA side project.\n\nCertifications\nAWS.\n"
    assert score(run(with_projects, "x"), "structure") == 100
    names = {s["name"]: s["optional"] for s in run(with_projects, "x")["sections"]}
    assert names["Projects"] and names["Certifications"] and not names["Education"]


# ---------- Overall ----------
def test_weights_sum_to_one():
    assert abs(sum(WEIGHTS.values()) - 1) < 1e-9


@pytest.mark.parametrize("name", sorted(RESUMES))
@pytest.mark.parametrize("ji", range(3))
def test_overall_is_the_weighted_sum_of_the_five_scores(name, ji):
    a = run(RESUMES[name], JOBS[ji]["description"])
    assert len(a["breakdown"]) == 5 and all(0 <= b["score"] <= 100 for b in a["breakdown"])
    assert a["overall"] == clamp(sum(b["score"] * b["weight"] for b in a["breakdown"]))
    assert abs(sum(b["points"] for b in a["breakdown"]) - a["overall"]) < 1  # displayed contributions add up


# ---------- Do the weights behave? Ordering across very different resumes ----------
def overall(name: str, ji: int = 0, text: str = "") -> int:
    return run(text or RESUMES[name], JOBS[ji]["description"])["overall"]


def test_better_fits_score_higher():
    o = {n: overall(n) for n in RESUMES}
    assert o["strong"] >= 80  # a strong match is reported as one
    assert o["strong"] > o["relevant_messy"] > o["senior_gaps"]
    assert o["tiny"] == min(o.values())


def test_unformatted_but_relevant_beats_polished_but_irrelevant():
    assert overall("relevant_messy") > overall("pretty_irrelevant") + 30


def test_skill_stuffing_does_not_beat_real_experience():
    o = {n: overall(n) for n in RESUMES}
    assert o["keyword_stuffed"] < o["senior_gaps"] < o["relevant_messy"]
    assert o["keyword_stuffed"] <= o["junior"]
    stuffed = run(RESUMES["keyword_stuffed"], JOBS[0]["description"])
    assert score(stuffed, "experience") == 0
    assert {s["proof"] for s in stuffed["skills"]["matched"]} == {"listed"}


@pytest.mark.parametrize("name", sorted(RESUMES))
@pytest.mark.parametrize("ji", range(3))
def test_structure_cannot_rescue_a_weak_fit(name, ji):
    a = run(RESUMES[name], JOBS[ji]["description"])
    structure = score(a, "structure")
    best_case = a["overall"] + (100 - structure) * WEIGHTS["structure"]
    assert (100 - structure) * WEIGHTS["structure"] <= 5  # polish can move the overall by 5 points at most
    if score(a, "skills") < 40 and score(a, "experience") < 40:
        assert best_case < 50  # a weak fit stays below "Partial match" even with a perfect layout


def test_adding_a_missing_required_skill_raises_the_score():
    base = RESUMES["junior"]
    better = base.replace("Education\n", "- Deployed Kubernetes services with Django and GraphQL for 20000 users.\n\nEducation\n", 1)
    assert overall("junior", text=better) > overall("junior")


def test_proving_a_listed_skill_raises_the_score():
    listed = "Experience\n- Built reports for 40 clients.\n\nSkills\nKubernetes\n"
    proved = "Experience\n- Built reports for 40 clients on Kubernetes.\n\nSkills\nKubernetes\n"
    job = "You need Kubernetes."
    assert run(proved, job)["overall"] > run(listed, job)["overall"]


def test_mistyped_everything_does_not_crash():
    a = run("", "You need Python and 5+ years.")
    assert a["overall"] <= 20 and a["experience"]["yearsFound"] is None
    assert run("Experience\n", "x")["skills"]["matched"] == []
