"""Sliding-window limiter on Gemini-spending routes (T-051 security review)."""

from __future__ import annotations

from typing import Any
from uuid import UUID, uuid4

import httpx

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.rate_limit import SlidingWindowLimiter, get_rate_limiter
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_limiter_blocks_over_limit_and_recovers_after_window() -> None:
    clock = FakeClock()
    limiter = SlidingWindowLimiter(clock=clock)
    assert all(limiter.allow([("u1", 3)], window_s=60) for _ in range(3))
    assert limiter.allow([("u1", 3)], window_s=60) is False
    assert limiter.allow([("u2", 3)], window_s=60) is True
    clock.now += 61
    assert limiter.allow([("u1", 3)], window_s=60) is True


def test_limiter_global_cap_applies_across_users_without_charging_rejected_calls() -> None:
    limiter = SlidingWindowLimiter(clock=FakeClock())
    assert limiter.allow([("a", 5), ("global", 2)], window_s=60)
    assert limiter.allow([("b", 5), ("global", 2)], window_s=60)
    assert limiter.allow([("c", 5), ("global", 2)], window_s=60) is False
    assert limiter.allow([("c", 5)], window_s=60) is True


def test_default_limits_let_a_judge_coach_for_a_minute() -> None:
    settings = Settings.for_testing()
    assert settings.rate_limit_verify_per_user >= 60
    assert settings.rate_limit_default_per_user >= 10


async def test_route_returns_429_with_error_envelope() -> None:
    settings = Settings.for_testing(rate_limit_default_per_user=1)
    user = CurrentUser(
        user_id=uuid4(),
        display_name="Judge (demo)",
        pseudonym="judge",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
        is_anonymous=True,
    )
    limiter = SlidingWindowLimiter(clock=FakeClock())
    app: Any = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_rate_limiter] = lambda: limiter
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        body = {"source_clip_id": str(uuid4())}
        first = await c.post(f"/v1/skills/{uuid4()}/compile", json=body)
        second = await c.post(f"/v1/skills/{uuid4()}/compile", json=body)
    assert first.status_code != 429
    assert second.status_code == 429
    assert second.json()["error"]["code"] == "rate_limited"
