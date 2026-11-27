"""Worker job handler: tts_hazards (BUILD_PLAN 14.8, T-027).

Synthesizes Hindi interrupt audio for every hazard in a skill version, uploads
to the Supabase `audio` bucket, and writes `interrupt_audio_path` into the
stored SkillGraph JSONB. Idempotent: hazards with an existing path are skipped.
"""

from __future__ import annotations

import json
import time
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from parampara.api.settings import Settings
from parampara.db.pool import open_db, resolve_database_url
from parampara.domain.generated import Kind4, Scope4, SkillGraph
from parampara.telemetry.recorder import get_telemetry_bus
from parampara.tools.tts import synthesize_and_upload_audio

SynthFn = Callable[[str, str, Settings], Awaitable[str | None]]


async def _default_synth(text_hi: str, storage_path: str, settings: Settings) -> str | None:
    return await synthesize_and_upload_audio(
        text_hi, storage_path, settings=settings, agent="tts_hazards"
    )


async def _load_graph_db(db_url: str, skill_version_id: UUID) -> SkillGraph | None:
    sql = "SELECT graph FROM skill_versions WHERE id = %s"
    async with open_db(db_url) as conn:
        row = await (await conn.execute(sql, (skill_version_id,))).fetchone()
    return SkillGraph.model_validate(row["graph"]) if row else None


async def _save_graph_db(db_url: str, skill_version_id: UUID, graph: SkillGraph) -> None:
    sql = "UPDATE skill_versions SET graph = %s::jsonb WHERE id = %s"
    payload = json.dumps(graph.model_dump(mode="json", exclude_none=True))
    async with open_db(db_url) as conn, conn.transaction():
        await conn.execute(sql, (payload, skill_version_id))


async def _synthesize_hazards(
    sv_id: UUID, graph: SkillGraph, synth: SynthFn, settings: Settings
) -> tuple[int, int, int]:
    generated, skipped, failed = 0, 0, 0
    for hazard in graph.hazards:
        if hazard.interrupt_audio_path:
            skipped += 1
            continue
        stored_path = await synth(hazard.interrupt_text.hi, f"{sv_id}/{hazard.id}.wav", settings)
        if stored_path:
            hazard.interrupt_audio_path = stored_path
            generated += 1
        else:
            failed += 1
    return generated, skipped, failed


async def handle_tts_hazards(
    payload: dict[str, Any],
    settings: Settings,
    *,
    synth_fn: SynthFn | None = None,
) -> dict[str, Any]:
    """Generate hazard audio clips for a skill version and persist paths."""
    sv_id, t0, bus = (
        UUID(str(payload["skill_version_id"])),
        time.perf_counter(),
        get_telemetry_bus(),
    )
    bus.record_trace(
        agent="worker", kind=Kind4.agent_start, summary=f"tts_hazards {sv_id}", scope=Scope4()
    )
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise RuntimeError("DATABASE_URL is required for tts_hazards")
    graph = await _load_graph_db(db_url, sv_id)
    if graph is None:
        raise RuntimeError(f"Skill version {sv_id} not found")
    generated, skipped, failed = await _synthesize_hazards(
        sv_id, graph, synth_fn or _default_synth, settings
    )
    if generated > 0:
        await _save_graph_db(db_url, sv_id, graph)
    bus.record_trace(
        agent="worker",
        kind=Kind4.agent_end,
        summary=f"tts_hazards {sv_id}: generated={generated}, skipped={skipped}, failed={failed}",
        scope=Scope4(),
        latency_ms=int((time.perf_counter() - t0) * 1000),
    )
    return {
        "skill_version_id": str(sv_id),
        "generated": generated,
        "skipped": skipped,
        "failed": failed,
    }
