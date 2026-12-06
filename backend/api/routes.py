"""HTTP routes. Business logic lives in modules/ and utils/."""
from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from api.schemas import Analysis, AnalyzeRequest, AtsResult, JobInsight, JobTextRequest, ResumeTextRequest
from config import settings
from modules.ats import ats_checks, ats_score
from modules.job_insight import analyze_job
from modules.matching import SCORING_INFO, WEIGHTS, analyze
from modules.skills import all_skills
from utils.file_handler import FileValidationError, extract_text

router = APIRouter(prefix="/api")

PREVIEW_CHARS = 3000


class UploadResponse(BaseModel):
    file_type: str
    pages: Optional[int]
    char_count: int
    word_count: int
    needs_ocr: bool
    preview: str
    text: str


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.post("/upload", response_model=UploadResponse)
async def upload_resume(file: UploadFile = File(...)) -> UploadResponse:
    # Read at most one byte over the limit so oversized files are rejected cheaply.
    content = await file.read(settings.max_upload_bytes + 1)
    try:
        doc = extract_text(file.filename or "", content, settings.max_upload_bytes)
    except FileValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return UploadResponse(
        file_type=doc.file_type,
        pages=doc.pages,
        char_count=len(doc.text),
        word_count=len(doc.text.split()),
        needs_ocr=doc.needs_ocr,
        preview=doc.text[:PREVIEW_CHARS],
        text=doc.text,
    )


# The routes below are plain `def`: they are CPU bound, so FastAPI runs them in its thread pool
# instead of blocking the event loop. Request bodies are processed in memory and never logged.


@router.post("/analyze", response_model=Analysis)
def analyze_resume(body: AnalyzeRequest) -> dict:
    return analyze(body.resumeText, body.resumeFileName, body.job.model_dump())


@router.post("/job/analyze", response_model=JobInsight)
def job_analysis(body: JobTextRequest) -> dict:
    return analyze_job(body.description)


@router.post("/ats", response_model=AtsResult)
def ats_check(body: ResumeTextRequest) -> dict:
    checks = ats_checks(body.resumeText)
    return {"score": ats_score(checks), "checks": checks}


@router.get("/skills")
def skills() -> List[dict]:
    return [{"name": s.name, "category": s.category} for s in all_skills()]


@router.get("/scoring")
def scoring() -> dict:
    """How the overall score is built: the five measures, their weights and what each one looks at."""
    return {"weights": [{"key": k, "label": label, "how": how, "weight": WEIGHTS[k]} for k, label, how in SCORING_INFO]}
