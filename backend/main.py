"""ResumeIQ API entry point. Run with: uvicorn main:app --reload"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.ai_routes import router as ai_router
from api.auth_routes import router as auth_router
from api.report_routes import router as report_router
from api.routes import router
from api.writing_routes import router as writing_router
from config import settings
from modules.db import init_db

@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="ResumeIQ API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(ai_router)
app.include_router(writing_router)
app.include_router(auth_router)
app.include_router(report_router)
