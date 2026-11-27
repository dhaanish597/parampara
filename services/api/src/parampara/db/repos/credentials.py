"""PostgreSQL repository for credentials issuance and lookup (BUILD_PLAN 20.3-20.4, T-033)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any
from uuid import UUID, uuid4

from parampara.db.pool import open_db
from parampara.domain.generated import ProofOfSkillCredential, SkillGraph
from parampara.tools.bkt import RunRecord
from parampara.tools.merkle import EVIDENCE_QUERY_SQL


@dataclass(frozen=True)
class CredentialIssuanceContext:
    org_id: UUID
    org_name: str
    org_city: str
    skill_id: UUID
    skill_version: int
    graph: SkillGraph
    subject_name: str
    subject_pseudonym: str
    master_name: str
    lineage: list[str]
    mastery_by_step: dict[str, float]
    recent_runs: list[RunRecord]
    total_sessions: int
    errors_in_final_run: int
    evidence_hashes: list[str]


@dataclass(frozen=True)
class StoredCredential:
    id: UUID
    subject_user_id: UUID
    skill_version_id: UUID
    status: str
    vc: ProofOfSkillCredential


async def _load_lineage(conn: Any, parent_version_id: UUID | None) -> list[str]:
    names: list[str] = []
    cur = parent_version_id
    for _ in range(5):
        if cur is None:
            break
        row = await (
            await conn.execute(
                "SELECT p.display_name, sv.parent_version_id FROM skill_versions sv "
                "JOIN profiles p ON p.id = sv.author_user_id WHERE sv.id = %s",
                (cur,),
            )
        ).fetchone()
        if row is None:
            break
        names.append(str(row["display_name"]))
        cur = UUID(str(row["parent_version_id"])) if row["parent_version_id"] else None
    return names


async def _fetch_user_history(
    conn: Any, user_id: UUID, skill_version_id: UUID
) -> tuple[dict[str, float], list[dict[str, Any]], list[str]]:
    m_rows = await (
        await conn.execute(
            "SELECT step_id, p_learned FROM mastery WHERE user_id = %s AND skill_version_id = %s",
            (user_id, skill_version_id),
        )
    ).fetchall()
    s_rows = await (
        await conn.execute(
            "SELECT mode::text AS mode, status::text AS status, summary FROM sessions "
            "WHERE trainee_user_id = %s AND skill_version_id = %s ORDER BY started_at ASC",
            (user_id, skill_version_id),
        )
    ).fetchall()
    ev_rows = await (
        await conn.execute(
            EVIDENCE_QUERY_SQL, {"user_id": user_id, "skill_version_id": skill_version_id}
        )
    ).fetchall()
    return (
        {str(r["step_id"]): float(r["p_learned"]) for r in m_rows},
        [dict(r) for r in s_rows],
        [str(r["hash_hex"]) for r in ev_rows],
    )


def _summarize_runs(s_rows: list[dict[str, Any]]) -> tuple[list[RunRecord], int]:
    completed = [r for r in s_rows if str(r["status"]) == "completed" and r["summary"]]
    runs = [
        RunRecord(clean_run=bool(r["summary"].get("clean_run", False)), mode=str(r["mode"]))
        for r in completed
    ]
    final_errs = (
        sum(len(st.get("errors") or []) for st in (completed[-1]["summary"].get("steps") or []))
        if completed
        else 0
    )
    return runs, final_errs


async def load_issuance_context_db(
    database_url: str, *, user_id: UUID, skill_version_id: UUID
) -> CredentialIssuanceContext | None:
    sv_sql = (
        "SELECT sv.skill_id, sv.version, sv.graph, sv.parent_version_id, "
        "s.org_id, o.name AS org_name, o.city AS org_city, mp.display_name AS master_name "
        "FROM skill_versions sv JOIN skills s ON s.id = sv.skill_id "
        "JOIN orgs o ON o.id = s.org_id JOIN profiles mp ON mp.id = sv.author_user_id "
        "WHERE sv.id = %s"
    )
    async with open_db(database_url) as conn:
        sv = await (await conn.execute(sv_sql, (skill_version_id,))).fetchone()
        subj = await (
            await conn.execute(
                "SELECT display_name, pseudonym FROM profiles WHERE id = %s", (user_id,)
            )
        ).fetchone()
        if sv is None or subj is None:
            return None
        mastery, s_rows, ev_hashes = await _fetch_user_history(conn, user_id, skill_version_id)
        parent_id = UUID(str(sv["parent_version_id"])) if sv["parent_version_id"] else None
        lineage = await _load_lineage(conn, parent_id)
    runs, final_errs = _summarize_runs(s_rows)
    return CredentialIssuanceContext(
        org_id=UUID(str(sv["org_id"])),
        org_name=str(sv["org_name"]),
        org_city=str(sv["org_city"]),
        skill_id=UUID(str(sv["skill_id"])),
        skill_version=int(sv["version"]),
        graph=SkillGraph.model_validate(sv["graph"]),
        subject_name=str(subj["display_name"]),
        subject_pseudonym=str(subj["pseudonym"]),
        master_name=str(sv["master_name"]),
        lineage=lineage,
        mastery_by_step=mastery,
        recent_runs=runs,
        total_sessions=len(s_rows),
        errors_in_final_run=final_errs,
        evidence_hashes=ev_hashes,
    )


async def insert_credential_db(
    database_url: str,
    *,
    credential_id: UUID | None = None,
    subject_user_id: UUID,
    skill_version_id: UUID,
    vc: ProofOfSkillCredential,
    evidence_root: str,
    cosigned_by: UUID,
) -> StoredCredential:
    cid = credential_id or uuid4()
    sql = (
        "INSERT INTO credentials "
        "(id, subject_user_id, skill_version_id, vc, status, evidence_root, cosigned_by) "
        "VALUES (%s, %s, %s, %s::jsonb, 'active', %s, %s)"
    )
    vc_json = json.dumps(vc.model_dump(mode="json", by_alias=True))
    async with open_db(database_url) as conn, conn.transaction():
        await conn.execute(
            sql, (cid, subject_user_id, skill_version_id, vc_json, evidence_root, cosigned_by)
        )
    return StoredCredential(
        id=cid,
        subject_user_id=subject_user_id,
        skill_version_id=skill_version_id,
        status="active",
        vc=vc,
    )


async def get_credential_db(database_url: str, credential_id: UUID) -> StoredCredential | None:
    sql = (
        "SELECT id, subject_user_id, skill_version_id, status::text AS status, vc "
        "FROM credentials WHERE id = %s"
    )
    async with open_db(database_url) as conn:
        row = await (await conn.execute(sql, (credential_id,))).fetchone()
    if row is None:
        return None
    return StoredCredential(
        id=UUID(str(row["id"])),
        subject_user_id=UUID(str(row["subject_user_id"])),
        skill_version_id=UUID(str(row["skill_version_id"])),
        status=str(row["status"]),
        vc=ProofOfSkillCredential.model_validate(row["vc"]),
    )


async def revoke_credential_db(database_url: str, credential_id: UUID) -> StoredCredential | None:
    sql = (
        "UPDATE credentials SET status = 'revoked' WHERE id = %s "
        "RETURNING id, subject_user_id, skill_version_id, status::text AS status, vc"
    )
    async with open_db(database_url) as conn, conn.transaction():
        row = await (await conn.execute(sql, (credential_id,))).fetchone()
    if row is None:
        return None
    return StoredCredential(
        id=UUID(str(row["id"])),
        subject_user_id=UUID(str(row["subject_user_id"])),
        skill_version_id=UUID(str(row["skill_version_id"])),
        status=str(row["status"]),
        vc=ProofOfSkillCredential.model_validate(row["vc"]),
    )
