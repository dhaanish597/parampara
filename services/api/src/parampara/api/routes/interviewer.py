"""Tacit interviewer routes: POST /interview and POST /tips (BUILD_PLAN 12.2, 15, T-028)."""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from parampara.agents.coach.token import mint_live_token
from parampara.agents.interviewer.builder import (
    build_interviewer_instruction,
    build_interviewer_live_config,
)
from parampara.api.deps import (
    CurrentUser,
    ensure_profile_exists,
    forbid_demo_edit,
    get_current_user,
    require_role,
)
from parampara.api.errors import AppError
from parampara.api.rate_limit import gemini_rate_limit
from parampara.api.settings import MAX_TIP_TEXT_CHARS, Settings, get_settings
from parampara.db.pool import open_db, resolve_database_url
from parampara.db.repos.skill_versions import get_skill_version
from parampara.domain.generated import Kind4, Scope4, SkillGraph, Tip
from parampara.telemetry.recorder import get_telemetry_bus

router = APIRouter(prefix="/v1")


class InterviewStartResponse(BaseModel):
    ephemeral_token: str
    model: str
    config: dict[str, Any]
    expires_at: datetime


class TipText(BaseModel):
    en: str = Field(min_length=1, max_length=MAX_TIP_TEXT_CHARS)
    hi: str = Field(min_length=1, max_length=MAX_TIP_TEXT_CHARS)


class SaveTipRequest(BaseModel):
    step_id: str = Field(max_length=64)
    text: TipText


class SaveTipResponse(BaseModel):
    saved: bool
    tip_id: str
    graph: SkillGraph


async def _persist_tip_db(database_url: str, *, skill_version_id: UUID, graph: SkillGraph) -> None:
    g_json = json.dumps(graph.model_dump(mode="json", exclude_none=True))
    async with open_db(database_url) as conn, conn.transaction():
        row = await (
            await conn.execute(
                "UPDATE skill_versions SET graph = %s::jsonb WHERE id = %s "
                "RETURNING skill_id, source_clip_id",
                (g_json, skill_version_id),
            )
        ).fetchone()
        if row and row["source_clip_id"]:
            await conn.execute(
                "UPDATE compile_runs SET draft_graph = %s::jsonb, updated_at = now() "
                "WHERE skill_id = %s AND source_clip_id = %s AND status = 'awaiting_review'",
                (g_json, row["skill_id"], row["source_clip_id"]),
            )


@router.post(
    "/skill-versions/{skill_version_id}/interview",
    response_model=InterviewStartResponse,
    dependencies=[Depends(gemini_rate_limit("interview"))],
)
async def start_interview(
    skill_version_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> InterviewStartResponse:
    ensure_profile_exists(user)
    sv = await get_skill_version(settings.database_url, skill_version_id)
    if sv is None:
        raise AppError(status_code=404, code="not_found", message="Skill version not found")
    require_role(user, sv.org_id, {"master", "supervisor", "owner"})
    prompt = build_interviewer_instruction(graph=sv.graph, master_name=user.display_name)
    cfg = build_interviewer_live_config(
        system_instruction=prompt, voice_name=settings.tts_voice_name
    )
    token, expires_at = await mint_live_token(
        settings=settings,
        system_instruction=prompt,
        live_config_dict=cfg,
        allow_offline_stub=settings.app_env == "local",
    )
    return InterviewStartResponse(
        ephemeral_token=token, model=settings.model_live, config=cfg, expires_at=expires_at
    )


@router.post("/skill-versions/{skill_version_id}/tips", response_model=SaveTipResponse)
async def save_interview_tip(
    skill_version_id: UUID,
    body: SaveTipRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> SaveTipResponse:
    ensure_profile_exists(user)
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    sv = await get_skill_version(db_url, skill_version_id)
    if sv is None:
        raise AppError(status_code=404, code="not_found", message="Skill version not found")
    require_role(user, sv.org_id, {"master", "supervisor", "owner"})
    forbid_demo_edit(
        user, allowed=sv.status != "approved", message="Approved skill versions are read-only"
    )
    step = next((s for s in sv.graph.steps if s.id == body.step_id), None)
    if step is None:
        raise AppError(status_code=400, code="unknown_step", message=f"Unknown step {body.step_id}")
    tip_id = f"tip_int_{uuid4().hex[:6]}"
    tip = Tip.model_validate(
        {"id": tip_id, "text": body.text.model_dump(mode="json"), "source": "interview"}
    )
    step.tips.append(tip)
    await _persist_tip_db(db_url, skill_version_id=skill_version_id, graph=sv.graph)
    get_telemetry_bus().record_trace(
        agent="interviewer",
        kind=Kind4.tool_call,
        summary=f"Saved interview tip {tip_id} on {body.step_id}",
        scope=Scope4(),
    )
    return SaveTipResponse(saved=True, tip_id=tip_id, graph=sv.graph)
