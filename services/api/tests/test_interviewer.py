"""Tests for tacit interviewer routes and prompt builder (BUILD_PLAN 15, T-028)."""

from __future__ import annotations

import json
from uuid import UUID, uuid4

import httpx
import psycopg
import pytest

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.db.repos.skill_versions import DEMO_SKILL_VERSION_ID

RAMESH_ID = UUID("20000000-0000-4000-8000-000000000001")


def _db_reachable(url: str) -> bool:
    if not url:
        return False
    try:
        with psycopg.connect(url, connect_timeout=1) as conn:
            conn.execute("SELECT 1")
        return True
    except psycopg.Error:
        return False


def _create_draft_version(db_url: str) -> UUID:
    sv_id = uuid4()
    with psycopg.connect(db_url, autocommit=True) as conn:
        row = conn.execute(
            "SELECT skill_id, graph FROM skill_versions WHERE id = %s",
            (DEMO_SKILL_VERSION_ID,),
        ).fetchone()
        assert row is not None
        skill_id, graph = row
        mv = conn.execute(
            "SELECT COALESCE(MAX(version), 0) FROM skill_versions WHERE skill_id = %s",
            (skill_id,),
        ).fetchone()
        next_v = int(mv[0]) + 1 if mv else 10
        conn.execute(
            "INSERT INTO skill_versions (id, skill_id, version, status, graph, author_user_id) "
            "VALUES (%s, %s, %s, 'draft', %s::jsonb, %s)",
            (sv_id, skill_id, next_v, json.dumps(graph), RAMESH_ID),
        )
    return sv_id


async def test_interviewer_start_and_save_tip_persists_with_interview_source() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    draft_id = _create_draft_version(live_settings.database_url)
    master = CurrentUser(
        user_id=RAMESH_ID,
        display_name="Ramesh (demo)",
        pseudonym="ramesh_master",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: live_settings
    app.dependency_overrides[get_current_user] = lambda: master
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        started = await c.post(f"/v1/skill-versions/{draft_id}/interview")
        assert started.status_code == 200, started.text
        cfg = started.json()["config"]
        assert cfg["responseModalities"] == ["AUDIO"]
        tool_names = [fn["name"] for fn in cfg["tools"][0]["functionDeclarations"]]
        assert tool_names == ["save_tip", "end_interview"]
        tip_resp = await c.post(
            f"/v1/skill-versions/{draft_id}/tips",
            json={
                "step_id": "s2",
                "text": {
                    "hi": "पहले अर्थ तार लगाने से झटका नहीं लगता।",
                    "en": "Always connect earth wire first for safety.",
                },
            },
        )
        assert tip_resp.status_code == 200, tip_resp.text
        body = tip_resp.json()
        assert body["saved"] is True
        s2 = next(s for s in body["graph"]["steps"] if s["id"] == "s2")
        assert any(t["id"] == body["tip_id"] and t["source"] == "interview" for t in s2["tips"])
