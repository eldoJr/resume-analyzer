"""Request and response models. Field names are camelCase because they are the JSON the frontend reads."""
# ruff: noqa: N815
from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field

MAX_RESUME_CHARS = 60_000
MAX_JOB_CHARS = 30_000


class JobIn(BaseModel):
    title: str = Field("", max_length=200)
    company: str = Field("", max_length=200)
    description: str = Field(..., min_length=20, max_length=MAX_JOB_CHARS)


class AnalyzeRequest(BaseModel):
    resumeText: str = Field(..., min_length=50, max_length=MAX_RESUME_CHARS)
    resumeFileName: str = Field("resume", max_length=255)
    job: JobIn


class JobTextRequest(BaseModel):
    description: str = Field(..., min_length=20, max_length=MAX_JOB_CHARS)


class ResumeTextRequest(BaseModel):
    resumeText: str = Field(..., min_length=50, max_length=MAX_RESUME_CHARS)


class InputValue(BaseModel):
    label: str
    value: str


class Criterion(BaseModel):
    label: str
    earned: float
    possible: float
    detail: str = ""


class ScoreComponent(BaseModel):
    key: str
    label: str
    weight: float
    score: int
    note: str
    # Added so a score can be checked: its share of the overall score, how it is computed and the numbers used.
    points: float = 0
    method: str = ""
    inputs: List[InputValue] = Field(default_factory=list)
    # What this score does not measure, and the criteria it is made of when it has a few.
    limits: str = ""
    criteria: List[Criterion] = Field(default_factory=list)


class Evidence(BaseModel):
    line: str
    section: str
    # The role or project the line belongs to, when it belongs to one.
    entry: Optional[str] = None


class NearMatch(BaseModel):
    line: str
    section: str
    why: str


class SkillMatch(BaseModel):
    name: str
    category: str
    importance: str
    # "demonstrated" = used in a role or project, "listed" = only in a skills list. Absent for missing skills.
    proof: Optional[str] = None
    # Set when the skill is counted as used because a skill that implies it is (Django implies Python).
    impliedBy: Optional[str] = None
    evidence: List[Evidence] = Field(default_factory=list)
    # Points this skill earned out of those possible, and why.
    points: Optional[float] = None
    possible: Optional[float] = None
    explanation: Optional[str] = None
    # For skills that were not found: the spellings searched, resume lines that share a word, and related skills shown.
    searched: List[str] = Field(default_factory=list)
    nearMatches: List[NearMatch] = Field(default_factory=list)
    relatedShown: List[str] = Field(default_factory=list)


class KeywordHit(BaseModel):
    term: str
    jobCount: int
    resumeCount: int
    evidence: Optional[str] = None
    searched: Optional[str] = None
    # Appears only once in the job description, so a weak signal.
    lowSignal: bool = False


class SectionCheck(BaseModel):
    name: str
    present: bool
    evidence: Optional[str] = None
    optional: bool = False


class Recommendation(BaseModel):
    id: str
    priority: str
    area: str
    title: str
    detail: str
    jobQuote: Optional[str] = None
    resumeLine: Optional[str] = None
    estimatedGain: Optional[int] = None


class SkillsResult(BaseModel):
    matched: List[SkillMatch]
    missing: List[SkillMatch]
    additional: List[str]


class Stats(BaseModel):
    words: int
    quantifiedBullets: int
    yearsFound: Optional[float]
    yearsRequired: Optional[int]


class RangeOut(BaseModel):
    text: str
    years: float
    relevant: bool = True


class RequiredSkillStatus(BaseModel):
    name: str
    status: str
    shownIn: List[str] = Field(default_factory=list)


class WorkItem(BaseModel):
    kind: str
    label: str
    title: str
    dates: Optional[str] = None
    years: Optional[float] = None
    skills: List[str] = Field(default_factory=list)
    counts: str
    relevant: bool


class ExperienceDetail(BaseModel):
    relevance: int
    yearsFound: Optional[float] = None
    yearsRelevant: Optional[float] = None
    yearsAsked: Optional[int] = None
    yearsFactor: int
    ranges: List[RangeOut]
    requiredSkills: List[RequiredSkillStatus]
    workItems: List[WorkItem] = Field(default_factory=list)
    policy: List[str] = Field(default_factory=list)
    reasons: List[str]


class Analysis(BaseModel):
    id: str
    createdAt: str
    resumeFileName: str
    job: JobIn
    overall: int
    breakdown: List[ScoreComponent]
    skills: SkillsResult
    keywords: List[KeywordHit]
    sections: List[SectionCheck]
    strengths: List[str]
    gaps: List[str]
    recommendations: List[Recommendation]
    resumeText: str
    stats: Stats
    experience: Optional[ExperienceDetail] = None
    quantifiedLines: List[str] = Field(default_factory=list)
    unquantifiedLines: List[str] = Field(default_factory=list)


class AtsCheck(BaseModel):
    id: str
    label: str
    status: str
    detail: str
    fix: Optional[str] = None


class AtsResult(BaseModel):
    score: int
    checks: List[AtsCheck]


class JobInsight(BaseModel):
    seniority: str
    years: Optional[int]
    workMode: str
    required: List[SkillMatch]
    preferred: List[SkillMatch]
    keywords: List[str]
    responsibilities: List[str]
    words: int
