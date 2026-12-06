"""Small in-memory sliding-window limiter that protects the API key from abuse.

One process only. If the API runs on several workers, move this to a shared store such as Redis.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque, Dict

WINDOW_SECONDS = 600


class SlidingWindow:
    def __init__(self, limit: int, window: float = WINDOW_SECONDS) -> None:
        self.limit, self.window = limit, window
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: float = 0.0) -> bool:
        now = now or time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True
