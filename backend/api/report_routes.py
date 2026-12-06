"""Saved reports. Saving is an explicit action by a signed-in user; nothing is stored otherwise."""
from __future__ import annotations

import json
import sqlite3
from typing import List

from fastapi import APIRouter, HTTPException

from api.deps import CurrentUser
from api.schemas import Analysis
from config import settings
from modules.db import connect

router = APIRouter(prefix="/api/reports", tags=["reports"])
MAX_PAYLOAD_BYTES = 300_000


@router.get("", response_model=List[Analysis])
def list_reports(user: sqlite3.Row = CurrentUser) -> List[dict]:
    with connect() as conn:
        rows = conn.execute("SELECT payload FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 200", (user["id"],)).fetchall()
    return [json.loads(r["payload"]) for r in rows]


@router.post("", response_model=Analysis, status_code=201)
def save_report(body: Analysis, user: sqlite3.Row = CurrentUser) -> dict:
    if not user["email_verified"]:
        raise HTTPException(403, "Verify your email address to save reports. You can resend the link from your account page.")
    payload = body.model_dump_json()
    if len(payload.encode("utf-8")) > MAX_PAYLOAD_BYTES:
        raise HTTPException(413, "This report is too large to save.")
    with connect() as conn:
        exists = conn.execute("SELECT 1 FROM reports WHERE user_id = ? AND id = ?", (user["id"], body.id)).fetchone()
        count = conn.execute("SELECT COUNT(*) AS n FROM reports WHERE user_id = ?", (user["id"],)).fetchone()["n"]
        if not exists and count >= settings.max_reports_per_user:
            raise HTTPException(409, f"You can save up to {settings.max_reports_per_user} reports. Delete one to make room.")
        conn.execute(
            "INSERT OR REPLACE INTO reports (user_id, id, created_at, payload) VALUES (?, ?, ?, ?)",
            (user["id"], body.id, body.createdAt, payload),
        )
    return json.loads(payload)


@router.delete("/{report_id}", status_code=204)
def delete_report(report_id: str, user: sqlite3.Row = CurrentUser) -> None:
    with connect() as conn:
        cur = conn.execute("DELETE FROM reports WHERE user_id = ? AND id = ?", (user["id"], report_id))
    if cur.rowcount == 0:
        raise HTTPException(404, "Report not found.")
