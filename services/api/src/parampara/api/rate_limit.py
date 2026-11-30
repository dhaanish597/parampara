"""In-memory sliding-window limiter for routes that spend Gemini quota (T-051)."""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Awaitable, Callable
from threading import Lock

from fastapi import Depends

from parampara.api.deps import CurrentUser, get_current_user
from parampara.api.errors import AppError
from parampara.api.settings import Settings, get_settings

Clock = Callable[[], float]


class SlidingWindowLimiter:
    """Counts hits per key inside a rolling window; a rejected call charges no key."""

    def __init__(self, clock: Clock = time.monotonic) -> None:
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = Lock()

    def allow(self, keys: list[tuple[str, int]], *, window_s: float) -> bool:
        now = self._clock()
        with self._lock:
            windows = [self._recent(key, now - window_s) for key, _ in keys]
            if any(len(w) >= limit for w, (_, limit) in zip(windows, keys, strict=True)):
                return False
            for w in windows:
                w.append(now)
            return True

    def _recent(self, key: str, cutoff: float) -> deque[float]:
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= cutoff:
            hits.popleft()
        return hits


_LIMITER = SlidingWindowLimiter()


def get_rate_limiter() -> SlidingWindowLimiter:
    return _LIMITER


def gemini_rate_limit(route: str) -> Callable[..., Awaitable[None]]:
    """Dependency: per-user limit for `route` plus one global cap over all Gemini routes."""

    async def _check(
        user: CurrentUser = Depends(get_current_user),  # noqa: B008
        settings: Settings = Depends(get_settings),  # noqa: B008
        limiter: SlidingWindowLimiter = Depends(get_rate_limiter),  # noqa: B008
    ) -> None:
        per_user = (
            settings.rate_limit_verify_per_user
            if route == "verify"
            else settings.rate_limit_default_per_user
        )
        keys = [
            (f"{route}:{user.user_id}", per_user),
            ("gemini:global", settings.rate_limit_global),
        ]
        if not limiter.allow(keys, window_s=settings.rate_limit_window_s):
            raise AppError(
                status_code=429, code="rate_limited", message="Too many requests; try again shortly"
            )

    return _check
