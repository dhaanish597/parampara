"""Factory Command Centre dashboard and admin usage routes (BUILD_PLAN 12.2 & 24, T-044)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from parampara.api.deps import CurrentUser, get_current_user, require_role
from parampara.api.errors import AppError
from parampara.api.settings import Settings, get_settings
from parampara.db.pool import open_db, resolve_database_url

router = APIRouter(prefix="/v1")


class DashboardResponse(BaseModel):
    org_id: UUID
    skill_matrix: list[dict[str, Any]]
    time_to_competency: list[dict[str, Any]]
    step_hotspots: list[dict[str, Any]]
    credentials: list[dict[str, Any]]
    data_earnings: dict[str, Any]
    agent_activity: dict[str, Any]


class UsageRow(BaseModel):
    agent: str
    model: str
    calls: int
    input_tokens: int
    output_tokens: int
    p50_ms: int
    p95_ms: int
    cost_usd: float


class AdminUsageResponse(BaseModel):
    rows: list[UsageRow]
    total_calls: int
    total_cost_usd: float


def _require_db(settings: Settings) -> str:
    url = resolve_database_url(settings.database_url)
    if not url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    return url


async def _load_dashboard_panels(conn: Any, org_id: UUID) -> dict[str, Any]:
    matrix = await (
        await conn.execute(
            "SELECT m.user_id::text, p.display_name, m.skill_version_id::text, m.status "
            "FROM v_skill_matrix m JOIN profiles p ON p.id = m.user_id "
            "WHERE m.org_id = %s ORDER BY p.display_name ASC",
            (org_id,),
        )
    ).fetchall()
    ttc = await (
        await conn.execute(
            "SELECT user_id::text, skill_version_id::text, hours, sessions_count, certified_at "
            "FROM v_time_to_competency WHERE org_id = %s ORDER BY certified_at DESC",
            (org_id,),
        )
    ).fetchall()
    hotspots = await (
        await conn.execute(
            "SELECT skill_version_id::text, step_id, runs, error_events, error_rate "
            "FROM v_step_hotspots WHERE org_id = %s ORDER BY error_rate DESC, error_events DESC",
            (org_id,),
        )
    ).fetchall()
    creds = await (
        await conn.execute(
            "SELECT c.id::text, p.display_name, c.status::text, c.issued_at "
            "FROM credentials c JOIN skill_versions sv ON sv.id = c.skill_version_id "
            "JOIN skills s ON s.id = sv.skill_id JOIN profiles p ON p.id = c.subject_user_id "
            "WHERE s.org_id = %s ORDER BY c.issued_at DESC LIMIT 20",
            (org_id,),
        )
    ).fetchall()
    return {
        "skill_matrix": [dict(r) for r in matrix],
        "time_to_competency": [dict(r) for r in ttc],
        "step_hotspots": [dict(r) for r in hotspots],
        "credentials": [dict(r) for r in creds],
    }


async def _load_totals(conn: Any, org_id: UUID) -> tuple[dict[str, Any], dict[str, Any]]:
    lic = await (
        await conn.execute(
            "SELECT count(*)::int AS licences_count, "
            "coalesce(sum(l.price_paise), 0)::bigint AS gross_paise "
            "FROM licences l JOIN datasets d ON d.id = l.dataset_id "
            "JOIN skill_versions sv ON sv.id = d.skill_version_id "
            "JOIN skills s ON s.id = sv.skill_id WHERE s.org_id = %s",
            (org_id,),
        )
    ).fetchone()
    paid = await (
        await conn.execute(
            "SELECT coalesce(sum(total_paise), 0)::bigint AS worker_paise FROM v_earnings"
        )
    ).fetchone()
    mc = await (
        await conn.execute(
            "SELECT count(*)::int AS calls, coalesce(sum(cost_usd), 0)::float AS cost_usd "
            "FROM model_calls"
        )
    ).fetchone()
    data_earnings = {
        "licences_count": int(lic["licences_count"]) if lic else 0,
        "gross_paise": int(lic["gross_paise"]) if lic else 0,
        "worker_paise": int(paid["worker_paise"]) if paid else 0,
    }
    agent_activity = {
        "calls": int(mc["calls"]) if mc else 0,
        "cost_usd": round(float(mc["cost_usd"]), 6) if mc else 0.0,
    }
    return data_earnings, agent_activity


@router.get("/orgs/{org_id}/dashboard", response_model=DashboardResponse)
async def get_org_dashboard(
    org_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> DashboardResponse:
    require_role(user, org_id, {"owner", "supervisor"})
    db_url = _require_db(settings)
    async with open_db(db_url) as conn:
        panels = await _load_dashboard_panels(conn, org_id)
        data_earnings, agent_activity = await _load_totals(conn, org_id)
    return DashboardResponse(
        org_id=org_id,
        skill_matrix=panels["skill_matrix"],
        time_to_competency=panels["time_to_competency"],
        step_hotspots=panels["step_hotspots"],
        credentials=panels["credentials"],
        data_earnings=data_earnings,
        agent_activity=agent_activity,
    )
