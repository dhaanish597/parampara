"""Skills and Skill Compiler routes (BUILD_PLAN 12.2, 14.2, T-021)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from parampara.agents.compiler.graph import approve_compile_run
from parampara.api.deps import (
    CurrentUser,
    ensure_profile_exists,
    forbid_demo_edit,
    get_current_user,
    require_role,
)
from parampara.api.errors import AppError
from parampara.api.rate_limit import gemini_rate_limit
from parampara.api.settings import Settings, get_settings
from parampara.db.jobs import enqueue_job
from parampara.db.pool import resolve_database_url
from parampara.db.repos.compiler import (
    create_compile_run_db,
    create_skill_db,
    get_compile_run_db,
    get_skill_db,
    update_compile_run_db,
    upsert_draft_skill_version_db,
)
from parampara.domain.generated import CompileRun, LintIssue, LocalizedText, SkillGraph
from parampara.tools.skill_lint import lint_skill_graph

router = APIRouter(prefix="/v1")


class CreateSkillRequest(BaseModel):
    org_id: UUID
    slug: str
    title: LocalizedText | None = None


class SkillResponse(BaseModel):
    id: UUID
    org_id: UUID
    slug: str
    current_version: int | None = None


class StartCompileRequest(BaseModel):
    source_clip_id: UUID


class PatchDraftRequest(BaseModel):
    graph: SkillGraph


class ApproveResponse(BaseModel):
    skill_version_id: UUID
    skill_id: UUID
    version: int
    status: str
    graph_sha256: str


def _require_db(settings: Settings) -> str:
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    return db_url


@router.post("/skills", response_model=SkillResponse)
async def create_skill(
    body: CreateSkillRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> SkillResponse:
    ensure_profile_exists(user)
    require_role(user, body.org_id, {"master", "supervisor", "owner"})
    # Anonymous judges share one demo org, so each gets a skill under their own slug.
    slug = f"{body.slug}-{user.user_id.hex[:8]}" if user.is_anonymous else body.slug
    rec = await create_skill_db(
        _require_db(settings), org_id=body.org_id, slug=slug, created_by=user.user_id
    )
    if user.is_anonymous and rec.created_by != user.user_id:
        raise AppError(status_code=409, code="slug_taken", message="Skill slug already in use")
    return SkillResponse(
        id=rec.id, org_id=rec.org_id, slug=rec.slug, current_version=rec.current_version
    )


@router.post(
    "/skills/{skill_id}/compile",
    response_model=CompileRun,
    dependencies=[Depends(gemini_rate_limit("compile"))],
)
async def start_compile(
    skill_id: UUID,
    body: StartCompileRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CompileRun:
    ensure_profile_exists(user)
    db_url = _require_db(settings)
    skill = await get_skill_db(db_url, skill_id)
    if skill is None:
        raise AppError(status_code=404, code="not_found", message="Skill not found")
    require_role(user, skill.org_id, {"master", "supervisor", "owner"})
    run = await create_compile_run_db(db_url, skill_id=skill_id, source_clip_id=body.source_clip_id)
    await enqueue_job(db_url, kind="compile_skill", payload={"compile_run_id": str(run.id)})
    return run


@router.get("/compile-runs/{run_id}", response_model=CompileRun)
async def get_compile_run(
    run_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CompileRun:
    db_url = _require_db(settings)
    run = await get_compile_run_db(db_url, run_id)
    if run is None:
        raise AppError(status_code=404, code="not_found", message="Compile run not found")
    skill = await get_skill_db(db_url, run.skill_id)
    if skill is not None:
        require_role(user, skill.org_id, {"master", "supervisor", "owner", "trainee"})
    return run


@router.patch("/compile-runs/{run_id}/draft", response_model=CompileRun)
async def patch_compile_draft(
    run_id: UUID,
    body: PatchDraftRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CompileRun:
    db_url = _require_db(settings)
    run = await get_compile_run_db(db_url, run_id)
    if run is None:
        raise AppError(status_code=404, code="not_found", message="Compile run not found")
    skill = await get_skill_db(db_url, run.skill_id)
    if skill is None:
        raise AppError(status_code=404, code="not_found", message="Skill not found")
    require_role(user, skill.org_id, {"supervisor", "owner"})
    forbid_demo_edit(
        user,
        allowed=skill.created_by == user.user_id,
        message="Demo users can only review their own skills",
    )
    issues = [
        LintIssue(path=i.path, code=i.code, message=i.message) for i in lint_skill_graph(body.graph)
    ]
    updated = await update_compile_run_db(
        db_url,
        run_id,
        status="awaiting_review",
        revision=run.revision,
        draft_graph=body.graph,
        lint_issues=issues,
        critic_issues=run.critic_issues,
    )
    await upsert_draft_skill_version_db(
        db_url,
        skill_id=skill.id,
        source_clip_id=run.source_clip_id,
        author_user_id=skill.created_by,
        graph=body.graph,
    )
    return updated


@router.post("/compile-runs/{run_id}/approve", response_model=ApproveResponse)
async def approve_compile(
    run_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> ApproveResponse:
    db_url = _require_db(settings)
    run = await get_compile_run_db(db_url, run_id)
    if run is None:
        raise AppError(status_code=404, code="not_found", message="Compile run not found")
    skill = await get_skill_db(db_url, run.skill_id)
    if skill is None:
        raise AppError(status_code=404, code="not_found", message="Skill not found")
    require_role(user, skill.org_id, {"supervisor", "owner"})
    forbid_demo_edit(
        user,
        allowed=skill.created_by == user.user_id,
        message="Demo users can only review their own skills",
    )
    try:
        rec = await approve_compile_run(db_url, run_id=run_id, approver_user_id=user.user_id)
    except ValueError as exc:
        raise AppError(status_code=400, code="lint_issues", message=str(exc)) from exc
    return ApproveResponse(
        skill_version_id=rec.skill_version_id,
        skill_id=rec.skill_id,
        version=rec.version,
        status=rec.status,
        graph_sha256=rec.graph_sha256,
    )
