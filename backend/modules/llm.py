"""Thin client for NVIDIA NIM's OpenAI-compatible chat completions API.

The API key stays on the server. Request and response text is never logged; only status and timing are.
"""
from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from config import settings

log = logging.getLogger("resumeiq.llm")


class LlmNotConfigured(Exception):
    """No NVIDIA_API_KEY is set."""


class LlmError(Exception):
    """The model call failed. The message is safe to show to users."""


async def complete(
    messages: List[Dict[str, str]],
    *,
    temperature: float = 0.4,
    max_tokens: Optional[int] = None,
    transport: Optional[httpx.AsyncBaseTransport] = None,
) -> str:
    if not settings.ai_enabled:
        raise LlmNotConfigured("AI features are not configured on this server.")
    payload: Dict[str, Any] = {
        "model": settings.nvidia_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens or settings.llm_max_tokens,
        "stream": False,
    }
    if settings.nvidia_disable_thinking:
        payload["chat_template_kwargs"] = {"enable_thinking": False}
    headers = {"Authorization": f"Bearer {settings.nvidia_api_key}", "Accept": "application/json"}
    started = time.monotonic()
    try:
        async with httpx.AsyncClient(
            base_url=settings.nvidia_base_url, timeout=settings.llm_timeout_seconds, transport=transport
        ) as client:
            res = await client.post("/chat/completions", json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        log.warning("nim timeout after %.1fs", time.monotonic() - started)
        raise LlmError("The AI service took too long to respond. Please try again.") from exc
    except httpx.HTTPError as exc:
        log.warning("nim transport error: %s", type(exc).__name__)
        raise LlmError("The AI service could not be reached. Please try again.") from exc
    log.info("nim status=%s ms=%d", res.status_code, (time.monotonic() - started) * 1000)
    if res.status_code == 429:
        raise LlmError("The AI service is busy. Please try again in a moment.")
    if res.status_code >= 400:
        raise LlmError("The AI service returned an error. Please try again.")
    try:
        text = res.json()["choices"][0]["message"]["content"]
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        raise LlmError("The AI service returned an unexpected response.") from exc
    if not isinstance(text, str) or not text.strip():
        raise LlmError("The AI service returned an empty response.")
    return text.strip()
