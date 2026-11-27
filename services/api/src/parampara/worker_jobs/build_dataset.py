"""Worker job handler: build_dataset (BUILD_PLAN 12.3 & 22, T-041)."""

from __future__ import annotations

import json
import time
from typing import Any
from uuid import UUID, uuid4

from parampara.agents.refinery.agent import render_data_card
from parampara.agents.refinery.pipeline import (
    CandidateEpisode,
    ConsentedEpisode,
    select_consented_episodes,
)
from parampara.api.settings import Settings
from parampara.db.pool import open_db, resolve_database_url
from parampara.db.repos.consents import list_all_consents_db
from parampara.domain.generated import Kind4, Scope, Scope4
from parampara.telemetry.recorder import get_telemetry_bus


async def _load_candidates(
    db_url: str, skill_version_id: UUID
) -> tuple[str, list[CandidateEpisode]]:
    async with open_db(db_url) as conn:
        sv = await (
            await conn.execute(
                "SELECT graph FROM skill_versions WHERE id = %s", (skill_version_id,)
            )
        ).fetchone()
        title = str((sv["graph"] or {}).get("title", {}).get("en", "Skill")) if sv else "Skill"
        rows = await (
            await conn.execute(
                "SELECT s.id AS session_id, s.clip_id, COALESCE(c.sha256, '') AS clip_sha256, "
                "s.trainee_user_id, p.pseudonym FROM sessions s "
                "JOIN profiles p ON p.id = s.trainee_user_id "
                "LEFT JOIN clips c ON c.id = s.clip_id "
                "WHERE s.skill_version_id = %s AND s.status = 'completed' "
                "ORDER BY s.started_at ASC",
                (skill_version_id,),
            )
        ).fetchall()
    return title, [
        CandidateEpisode(
            session_id=UUID(str(r["session_id"])),
            clip_id=UUID(str(r["clip_id"])) if r["clip_id"] else None,
            clip_sha256=str(r["clip_sha256"]),
            contributor_user_id=UUID(str(r["trainee_user_id"])),
            contributor_pseudonym=str(r["pseudonym"]),
            role="trainee",
        )
        for r in rows
    ]


def _episode_meta_json(idx: int, ep: ConsentedEpisode, title: str) -> str:
    return json.dumps(
        {
            "episode_index": idx,
            "session_id": str(ep.candidate.session_id),
            "contributor_pseudonym": ep.candidate.contributor_pseudonym,
            "role": ep.candidate.role,
            "consent_record_hash": ep.consent_hash,
            "steps": 6,
            "errors": 0,
            "corrections": 0,
            "quality": 0.9,
            "duration_ms": 90000,
            "language_instruction": f"Complete {title} safely.",
        }
    )


async def _insert_episode_row(
    conn: Any, dataset_id: UUID, idx: int, ep: ConsentedEpisode, title: str
) -> None:
    sql = (
        "INSERT INTO dataset_episodes (dataset_id, episode_index, session_id, "
        "contributor_user_id, role, consent_record_id, meta) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)"
    )
    params = (
        dataset_id,
        idx,
        ep.candidate.session_id,
        ep.candidate.contributor_user_id,
        ep.candidate.role,
        ep.consent_record_id,
        _episode_meta_json(idx, ep, title),
    )
    await conn.execute(sql, params)


async def _persist_dataset(
    db_url: str,
    *,
    dataset_id: UUID,
    sv_id: UUID,
    scope: Scope,
    title: str,
    consented: list[ConsentedEpisode],
) -> None:
    contributors = {c.candidate.contributor_user_id for c in consented}
    hours = round(len(consented) * (90.0 / 3600.0), 3)
    name = f"{title} ({scope.value})"
    card = render_data_card(
        name=name,
        skill_title=title,
        scope=scope.value,
        fps=30,
        contributor_count=len(contributors),
        episode_count=len(consented),
        hours=hours,
    )
    ins_sql = (
        "INSERT INTO datasets (id, skill_version_id, scope, name, episode_count, hours, "
        "export_path, data_card_md) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)"
    )
    params = (
        dataset_id,
        sv_id,
        scope.value,
        name,
        len(consented),
        hours,
        f"datasets/{dataset_id}/",
        card,
    )
    async with open_db(db_url) as conn, conn.transaction():
        await conn.execute(ins_sql, params)
        for idx, ep in enumerate(consented):
            await _insert_episode_row(conn, dataset_id, idx, ep, title)


async def handle_build_dataset(payload: dict[str, Any], settings: Settings) -> dict[str, Any]:
    """Build a consented dataset for (skill_version_id, scope) and persist rows."""
    sv_id, scope = UUID(str(payload["skill_version_id"])), Scope(str(payload["scope"]))
    t0, bus = time.perf_counter(), get_telemetry_bus()
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise RuntimeError("DATABASE_URL is required for build_dataset")
    dataset_id = uuid4()
    bus.record_trace(
        agent="refinery",
        kind=Kind4.agent_start,
        summary=f"Building dataset for {sv_id} ({scope.value})",
        scope=Scope4(dataset_id=dataset_id),
    )
    title, cands = await _load_candidates(db_url, sv_id)
    consented = select_consented_episodes(await list_all_consents_db(db_url), cands, scope)
    await _persist_dataset(
        db_url, dataset_id=dataset_id, sv_id=sv_id, scope=scope, title=title, consented=consented
    )
    bus.record_trace(
        agent="refinery",
        kind=Kind4.agent_end,
        summary=f"Dataset {dataset_id} built ({len(consented)} episodes)",
        scope=Scope4(dataset_id=dataset_id),
        latency_ms=int((time.perf_counter() - t0) * 1000),
    )
    return {"dataset_id": str(dataset_id), "episode_count": len(consented)}
