"""Tests for TTS tool and tts_hazards worker job (BUILD_PLAN 14.8, T-027)."""

from __future__ import annotations

import json
from uuid import UUID, uuid4

import psycopg
import pytest

from parampara.api.settings import Settings
from parampara.db.repos.skill_versions import DEMO_SKILL_VERSION_ID
from parampara.worker_jobs.tts_hazards import handle_tts_hazards


def _db_reachable(url: str) -> bool:
    if not url:
        return False
    try:
        with psycopg.connect(url, connect_timeout=1) as conn:
            conn.execute("SELECT 1")
        return True
    except psycopg.Error:
        return False


def _clone_skill_version(db_url: str, clear_paths: bool = True) -> UUID:
    new_id = uuid4()
    with psycopg.connect(db_url, autocommit=True) as conn:
        row = conn.execute(
            "SELECT skill_id, graph, author_user_id FROM skill_versions WHERE id = %s",
            (DEMO_SKILL_VERSION_ID,),
        ).fetchone()
        assert row is not None
        skill_id, graph, author_id = row
        if clear_paths:
            for h in graph.get("hazards", []):
                h.pop("interrupt_audio_path", None)
        max_v = conn.execute(
            "SELECT COALESCE(MAX(version), 0) FROM skill_versions WHERE skill_id = %s",
            (skill_id,),
        ).fetchone()
        next_v = int(max_v[0]) + 1 if max_v else 99
        conn.execute(
            "INSERT INTO skill_versions (id, skill_id, version, status, graph, author_user_id) "
            "VALUES (%s, %s, %s, 'approved', %s::jsonb, %s)",
            (new_id, skill_id, next_v, json.dumps(graph), author_id),
        )
    return new_id


async def test_tts_hazards_writes_paths_and_is_idempotent() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    sv_id = _clone_skill_version(live_settings.database_url, clear_paths=True)
    calls: list[str] = []

    async def fake_synth(text_hi: str, rel_path: str, _settings: Settings) -> str | None:
        calls.append(text_hi)
        return f"audio/{rel_path}"

    res1 = await handle_tts_hazards(
        {"skill_version_id": str(sv_id)}, live_settings, synth_fn=fake_synth
    )
    assert res1["generated"] >= 1 and res1["failed"] == 0
    assert len(calls) == res1["generated"]

    res2 = await handle_tts_hazards(
        {"skill_version_id": str(sv_id)}, live_settings, synth_fn=fake_synth
    )
    assert res2["generated"] == 0 and res2["skipped"] == res1["generated"]


async def test_tts_hazards_leaves_path_empty_on_failure() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    sv_id = _clone_skill_version(live_settings.database_url, clear_paths=True)

    async def failing_synth(_text_hi: str, _rel_path: str, _settings: Settings) -> str | None:
        return None

    res = await handle_tts_hazards(
        {"skill_version_id": str(sv_id)}, live_settings, synth_fn=failing_synth
    )
    assert res["generated"] == 0 and res["failed"] >= 1
