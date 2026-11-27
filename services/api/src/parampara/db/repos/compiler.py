"""PostgreSQL repository for skills and compile runs (BUILD_PLAN 11.1, 14.2, CR-006)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any
from uuid import UUID, uuid4

from parampara.db.pool import open_db
from parampara.domain.generated import (
    CompileRun,
    CriticIssue,
    LintIssue,
    SkillGraph,
    Status,
)
from parampara.tools.hashing import sha256_bytes
from parampara.tools.jcs import canonicalize_bytes


@dataclass(frozen=True)
class SkillRecord:
    id: UUID
    org_id: UUID
    slug: str
    current_version: int | None
    created_by: UUID


@dataclass(frozen=True)
class ApprovedVersionRecord:
    skill_version_id: UUID
    skill_id: UUID
    version: int
    status: str
    graph_sha256: str


def _row_to_compile_run(row: dict[str, Any]) -> CompileRun:
    graph_raw = row.get("draft_graph")
    return CompileRun(
        id=UUID(str(row["id"])),
        skill_id=UUID(str(row["skill_id"])),
        source_clip_id=UUID(str(row["source_clip_id"])),
        status=Status(str(row["status"])),
        revision=int(row["revision"]),
        draft_graph=SkillGraph.model_validate(graph_raw) if graph_raw else None,
        lint_issues=[LintIssue.model_validate(x) for x in (row.get("lint_issues") or [])],
        critic_issues=[CriticIssue.model_validate(x) for x in (row.get("critic_issues") or [])],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


async def create_skill_db(
    database_url: str, *, org_id: UUID, slug: str, created_by: UUID
) -> SkillRecord:
    sid = uuid4()
    sql = (
        "INSERT INTO skills (id, org_id, slug, created_by) VALUES (%s, %s, %s, %s) "
        "ON CONFLICT (org_id, slug) DO UPDATE SET slug = EXCLUDED.slug "
        "RETURNING id, org_id, slug, current_version, created_by"
    )
    async with open_db(database_url) as conn, conn.transaction():
        row = await (await conn.execute(sql, (sid, org_id, slug, created_by))).fetchone()
    if row is None:
        raise RuntimeError("Failed to create skill")
    return SkillRecord(
        id=UUID(str(row["id"])),
        org_id=UUID(str(row["org_id"])),
        slug=str(row["slug"]),
        current_version=int(row["current_version"]) if row["current_version"] is not None else None,
        created_by=UUID(str(row["created_by"])),
    )


async def get_skill_db(database_url: str, skill_id: UUID) -> SkillRecord | None:
    sql = "SELECT id, org_id, slug, current_version, created_by FROM skills WHERE id = %s"
    async with open_db(database_url) as conn:
        row = await (await conn.execute(sql, (skill_id,))).fetchone()
    if row is None:
        return None
    return SkillRecord(
        id=UUID(str(row["id"])),
        org_id=UUID(str(row["org_id"])),
        slug=str(row["slug"]),
        current_version=int(row["current_version"]) if row["current_version"] is not None else None,
        created_by=UUID(str(row["created_by"])),
    )


async def create_compile_run_db(
    database_url: str, *, skill_id: UUID, source_clip_id: UUID
) -> CompileRun:
    run_id = uuid4()
    sql = (
        "INSERT INTO compile_runs (id, skill_id, source_clip_id, status, langgraph_thread_id) "
        "VALUES (%s, %s, %s, 'queued', %s) RETURNING *"
    )
    async with open_db(database_url) as conn, conn.transaction():
        row = await (
            await conn.execute(sql, (run_id, skill_id, source_clip_id, str(run_id)))
        ).fetchone()
    if row is None:
        raise RuntimeError("Failed to create compile run")
    return _row_to_compile_run(dict(row))


async def get_compile_run_db(database_url: str, run_id: UUID) -> CompileRun | None:
    sql = "SELECT * FROM compile_runs WHERE id = %s"
    async with open_db(database_url) as conn:
        row = await (await conn.execute(sql, (run_id,))).fetchone()
    return _row_to_compile_run(dict(row)) if row else None


async def update_compile_run_db(
    database_url: str,
    run_id: UUID,
    *,
    status: str,
    revision: int,
    draft_graph: SkillGraph | None,
    lint_issues: list[LintIssue],
    critic_issues: list[CriticIssue],
) -> CompileRun:
    sql = (
        "UPDATE compile_runs SET status = %s, revision = %s, draft_graph = %s::jsonb, "
        "lint_issues = %s::jsonb, critic_issues = %s::jsonb, updated_at = now() "
        "WHERE id = %s RETURNING *"
    )
    g_json = (
        json.dumps(draft_graph.model_dump(mode="json", exclude_none=True)) if draft_graph else None
    )
    l_json = json.dumps([i.model_dump(mode="json") for i in lint_issues])
    c_json = json.dumps([i.model_dump(mode="json") for i in critic_issues])
    async with open_db(database_url) as conn, conn.transaction():
        row = await (
            await conn.execute(sql, (status, revision, g_json, l_json, c_json, run_id))
        ).fetchone()
    if row is None:
        raise RuntimeError("Failed to update compile run")
    return _row_to_compile_run(dict(row))


async def upsert_draft_skill_version_db(
    database_url: str,
    *,
    skill_id: UUID,
    source_clip_id: UUID,
    author_user_id: UUID,
    graph: SkillGraph,
) -> UUID:
    """Create or update a draft skill_versions row at awaiting_review (CR-006)."""
    g_json = json.dumps(graph.model_dump(mode="json", exclude_none=True))
    async with open_db(database_url) as conn, conn.transaction():
        existing = await (
            await conn.execute(
                "SELECT id FROM skill_versions "
                "WHERE skill_id = %s AND source_clip_id = %s AND status = 'draft' LIMIT 1",
                (skill_id, source_clip_id),
            )
        ).fetchone()
        if existing:
            sv_id = UUID(str(existing["id"]))
            await conn.execute(
                "UPDATE skill_versions SET graph = %s::jsonb WHERE id = %s", (g_json, sv_id)
            )
            return sv_id
        max_row = await (
            await conn.execute(
                "SELECT COALESCE(MAX(version), 0) AS mv FROM skill_versions WHERE skill_id = %s",
                (skill_id,),
            )
        ).fetchone()
        next_v = int(max_row["mv"]) + 1 if max_row else 1
        sv_id = uuid4()
        await conn.execute(
            "INSERT INTO skill_versions (id, skill_id, version, status, graph, author_user_id, "
            "source_clip_id) VALUES (%s, %s, %s, 'draft', %s::jsonb, %s, %s)",
            (sv_id, skill_id, next_v, g_json, author_user_id, source_clip_id),
        )
        return sv_id


async def approve_draft_skill_version_db(
    database_url: str,
    *,
    skill_id: UUID,
    source_clip_id: UUID,
    author_user_id: UUID,
    approver_user_id: UUID,
    graph: SkillGraph,
) -> ApprovedVersionRecord:
    """Approve the draft skill_version, compute graph_sha256, and update skills.current_version."""
    sv_id = await upsert_draft_skill_version_db(
        database_url,
        skill_id=skill_id,
        source_clip_id=source_clip_id,
        author_user_id=author_user_id,
        graph=graph,
    )
    digest = sha256_bytes(canonicalize_bytes(graph.model_dump(mode="json", exclude_none=True)))
    async with open_db(database_url) as conn, conn.transaction():
        row = await (
            await conn.execute(
                "UPDATE skill_versions SET status = 'approved', approved_by = %s, "
                "approved_at = now(), graph_sha256 = %s WHERE id = %s RETURNING version",
                (approver_user_id, digest, sv_id),
            )
        ).fetchone()
        if row is None:
            raise RuntimeError("Failed to approve skill version")
        ver = int(row["version"])
        await conn.execute("UPDATE skills SET current_version = %s WHERE id = %s", (ver, skill_id))
    return ApprovedVersionRecord(
        skill_version_id=sv_id,
        skill_id=skill_id,
        version=ver,
        status="approved",
        graph_sha256=digest,
    )
