"""Tests for refinery agent, build_dataset job, and dataset routes (T-041)."""

from __future__ import annotations

from typing import Any
from uuid import UUID, uuid4

import httpx
import psycopg
import pytest

from parampara.agents.llm import GatewayResult
from parampara.agents.refinery.agent import (
    RefineryAgentOutput,
    render_data_card,
    run_refinery_agent,
)
from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.db.repos.skill_versions import DEMO_SKILL_VERSION_ID

OWNER_ID = UUID("20000000-0000-4000-8000-000000000005")


def _db_reachable(url: str) -> bool:
    if not url:
        return False
    try:
        with psycopg.connect(url, connect_timeout=1) as conn:
            conn.execute("SELECT 1")
        return True
    except psycopg.Error:
        return False


async def test_refinery_agent_fails_when_data_card_has_missing_fields() -> None:
    async def fake_llm(**_kwargs: Any) -> GatewayResult:
        out = RefineryAgentOutput(episodes=[], card_missing=["blurring", "no-surveillance clause"])
        return GatewayResult("{}", out, None, None, "m", 10, 10, 10)

    card = render_data_card(
        name="Demo",
        skill_title="Terminal Wiring",
        scope="robotics_research",
        fps=30,
        contributor_count=1,
        episode_count=1,
        hours=0.1,
    )
    assert "no_biometric_identification" in card
    with pytest.raises(ValueError, match="blurring"):
        await run_refinery_agent(
            dataset_id=uuid4(),
            skill_title="Terminal Wiring",
            episode_inputs=[],
            data_card_md=card,
            settings=Settings.for_testing(),
            llm_fn=fake_llm,
        )


async def test_dataset_routes_enqueue_list_detail_and_preview_db() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    buyer = CurrentUser(
        user_id=OWNER_ID,
        display_name="Owner (demo)",
        pseudonym="owner_demo",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: live_settings
    app.dependency_overrides[get_current_user] = lambda: buyer
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        enq = await c.post(
            "/v1/datasets",
            json={"skill_version_id": str(DEMO_SKILL_VERSION_ID), "scope": "robotics_research"},
        )
        assert enq.status_code == 200 and "job_id" in enq.json()
        lst = await c.get("/v1/datasets")
        assert lst.status_code == 200
        items = lst.json()["items"]
        if items:
            ds_id = items[0]["id"]
            det = await c.get(f"/v1/datasets/{ds_id}")
            assert det.status_code == 200 and det.json()["dataset"]["id"] == ds_id
            eps = det.json()["episodes"]
            if eps:
                idx = eps[0]["episode_index"]
                prev = await c.get(f"/v1/datasets/{ds_id}/episodes/{idx}/preview")
                assert prev.status_code == 200 and "segments" in prev.json()
