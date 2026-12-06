"""Template-based writing helpers (no AI model needed). The AI versions live in ai_routes."""
# ruff: noqa: N815
from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field

from api.schemas import Analysis, SkillMatch
from modules import tailoring

router = APIRouter(prefix="/api", tags=["writing"])


class BulletPair(BaseModel):
    original: str
    suggestion: str


class TailorPlanOut(BaseModel):
    summary: str
    addSkills: List[SkillMatch]
    keywordGaps: List[str]
    bullets: List[BulletPair]


class CoverTemplateRequest(BaseModel):
    report: Analysis
    language: str = Field("en", pattern="^(en|es|fr|de)$")
    tone: str = Field("formal", pattern="^(formal|friendly)$")
    name: str = Field("", max_length=120)
    extra: str = Field("", max_length=1000)


class SummarySuggestRequest(BaseModel):
    title: str = Field("", max_length=200)
    skills: str = Field("", max_length=2000)
    company: Optional[str] = Field(None, max_length=200)


class StrengthenRequest(BaseModel):
    bullets: List[str] = Field(..., min_length=1, max_length=30)


@router.post("/optimize/plan", response_model=TailorPlanOut)
def optimize_plan(report: Analysis) -> dict:
    return tailoring.tailor_plan(report.model_dump())


@router.post("/cover-letter/template")
def cover_letter_template(body: CoverTemplateRequest) -> dict:
    letter = tailoring.cover_letter_template(
        body.report.model_dump(), lang=body.language, tone=body.tone, name=body.name.strip() or "Your name", extra=body.extra
    )
    return {"letter": letter}


@router.post("/builder/summary")
def builder_summary(body: SummarySuggestRequest) -> dict:
    return {"summary": tailoring.suggest_summary(body.title, body.skills, body.company)}


@router.post("/builder/strengthen")
def builder_strengthen(body: StrengthenRequest) -> dict:
    return {"bullets": [tailoring.strengthen_bullet(b) if b.strip() else b for b in body.bullets]}
