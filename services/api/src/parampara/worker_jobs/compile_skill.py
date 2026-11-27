"""Worker job handler: compile_skill (BUILD_PLAN 12.3, 14.2, T-021)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from parampara.agents.compiler.graph import persist_review_interrupt, run_compiler_graph
from parampara.agents.compiler.models import CompileState
from parampara.api.settings import Settings
from parampara.db.pool import resolve_database_url
from parampara.db.repos.compiler import get_compile_run_db, get_skill_db, update_compile_run_db


async def handle_compile_skill(payload: dict[str, Any], settings: Settings) -> dict[str, Any]:
    """Execute a compile_skill job until the awaiting_review interrupt."""
    run_id = UUID(str(payload["compile_run_id"]))
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise RuntimeError("DATABASE_URL is required for compile_skill")
    run = await get_compile_run_db(db_url, run_id)
    if run is None:
        raise RuntimeError(f"Compile run {run_id} not found")
    if run.status.value in ("awaiting_review", "approved"):
        return {"compile_run_id": str(run_id), "status": run.status.value, "skipped": True}
    skill = await get_skill_db(db_url, run.skill_id)
    if skill is None:
        raise RuntimeError(f"Skill {run.skill_id} not found")
    await update_compile_run_db(
        db_url,
        run_id,
        status="running",
        revision=run.revision,
        draft_graph=run.draft_graph,
        lint_issues=run.lint_issues,
        critic_issues=run.critic_issues,
    )
    state = CompileState(
        compile_run_id=str(run_id),
        skill_id=str(run.skill_id),
        clip_id=str(run.source_clip_id),
    )
    await run_compiler_graph(state, settings)
    sv_id = await persist_review_interrupt(db_url, state=state, author_user_id=skill.created_by)
    return {
        "compile_run_id": str(run_id),
        "status": "awaiting_review",
        "draft_skill_version_id": str(sv_id),
    }
