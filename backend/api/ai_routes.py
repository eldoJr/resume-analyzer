"""AI endpoints, backed by NVIDIA NIM.

Every request must carry `consent: true`, because the text is sent to a third-party model provider.
Results are returned to the caller and not stored.
"""
# ruff: noqa: N815
from __future__ import annotations

from typing import Any, Awaitable, Callable, List, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from api.schemas import MAX_JOB_CHARS, MAX_RESUME_CHARS
from config import settings
from modules import ai, llm
from modules.ratelimit import SlidingWindow

router = APIRouter(prefix="/api/ai", tags=["ai"])
_limiter = SlidingWindow(limit=settings.ai_rate_limit)


class AiBase(BaseModel):
    consent: bool = Field(..., description="The user agreed to send this text to the AI provider.")


class JobText(BaseModel):
    title: str = Field("", max_length=200)
    company: str = Field("", max_length=200)
    description: str = Field(..., min_length=20, max_length=MAX_JOB_CHARS)


class TailorRequest(AiBase):
    resumeText: str = Field(..., min_length=50, max_length=MAX_RESUME_CHARS)
    job: JobText
    missingSkills: List[str] = Field(default_factory=list, max_length=30)
    matchedSkills: List[str] = Field(default_factory=list, max_length=60)


class CoverLetterRequest(AiBase):
    resumeText: str = Field(..., min_length=50, max_length=MAX_RESUME_CHARS)
    job: JobText
    language: str = Field("en", pattern="^(en|es|fr|de)$")
    tone: str = Field("formal", pattern="^(formal|friendly)$")
    name: str = Field("", max_length=120)
    extra: str = Field("", max_length=1000)


class BulletsRequest(AiBase):
    bullets: List[str] = Field(..., min_length=1, max_length=12)
    role: str = Field("", max_length=200)
    jobTitle: Optional[str] = Field(None, max_length=200)


class SummaryRequest(AiBase):
    title: str = Field("", max_length=200)
    skills: List[str] = Field(default_factory=list, max_length=40)
    experience: str = Field("", max_length=6000)
    jobTitle: Optional[str] = Field(None, max_length=200)


def _guard(request: Request, consent: bool) -> None:
    if not settings.ai_enabled:
        raise HTTPException(503, "AI features are not configured on this server.")
    if not consent:
        raise HTTPException(400, "Consent is required before text is sent to the AI provider.")
    client = request.client.host if request.client else "unknown"
    if not _limiter.allow(client):
        raise HTTPException(429, "Too many AI requests. Please wait a few minutes and try again.")


async def _run(call: Callable[[], Awaitable[Any]]) -> Any:
    try:
        return await call()
    except llm.LlmNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except llm.LlmError as exc:
        raise HTTPException(502, str(exc))


@router.get("/status")
def status() -> dict:
    return {"enabled": settings.ai_enabled, "provider": "NVIDIA NIM", "model": settings.nvidia_model if settings.ai_enabled else None}


@router.post("/tailor")
async def tailor(body: TailorRequest, request: Request) -> dict:
    _guard(request, body.consent)
    return await _run(
        lambda: ai.tailor(body.resumeText, body.job.title, body.job.company, body.job.description, body.missingSkills, body.matchedSkills)
    )


@router.post("/cover-letter")
async def cover_letter(body: CoverLetterRequest, request: Request) -> dict:
    _guard(request, body.consent)
    text = await _run(
        lambda: ai.write_cover_letter(
            body.resumeText, body.job.title, body.job.company, body.job.description,
            lang=body.language, tone=body.tone, name=body.name or "the candidate", extra=body.extra,
        )
    )
    return {"letter": text}


@router.post("/bullets")
async def bullets(body: BulletsRequest, request: Request) -> dict:
    _guard(request, body.consent)
    items = [b.strip()[:500] for b in body.bullets]
    return {"bullets": await _run(lambda: ai.rewrite_bullets(items, body.role, body.jobTitle))}


@router.post("/summary")
async def summary(body: SummaryRequest, request: Request) -> dict:
    _guard(request, body.consent)
    return {"summary": await _run(lambda: ai.write_summary(body.title, body.skills, body.experience, body.jobTitle))}
