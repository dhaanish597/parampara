"""Tests for dashboard views endpoint and admin usage endpoint (T-044)."""

from __future__ import annotations

from uuid import UUID

import httpx
import psycopg
import pytest

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings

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


async def test_dashboard_and_admin_usage_endpoints_db() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    owner = CurrentUser(
        user_id=OWNER_ID,
        display_name="Owner (demo)",
        pseudonym="owner_demo",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: live_settings
    app.dependency_overrides[get_current_user] = lambda: owner
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        dash = await c.get(f"/v1/orgs/{DEFAULT_DEMO_ORG_ID}/dashboard")
        assert dash.status_code == 200, dash.text
        data = dash.json()
        assert isinstance(data["skill_matrix"], list)
        assert isinstance(data["step_hotspots"], list)
        assert "licences_count" in data["data_earnings"]
        assert "calls" in data["agent_activity"]

        usage = await c.get("/v1/admin/usage")
        assert usage.status_code == 200, usage.text
        assert "items" in usage.json()
