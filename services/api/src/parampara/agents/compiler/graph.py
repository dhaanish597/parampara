"""Skill Compiler state graph with 25-node cap and review interrupt (BUILD_PLAN 14.2, T-021)."""

from __future__ import annotations

import re
from uuid import UUID

from parampara.agents.compiler.models import CompileState
from parampara.agents.compiler.nodes import (
    LLMCallable,
    run_assemble,
    run_critic,
    run_detail_steps,
    run_ingest,
    run_lint,
    run_segment,
    run_sop,
)
from parampara.agents.llm import generate
from parampara.api.settings import Settings
from parampara.db.jobs import enqueue_job
from parampara.db.repos.compiler import (
    ApprovedVersionRecord,
    approve_draft_skill_version_db,
    get_compile_run_db,
    get_skill_db,
    update_compile_run_db,
    upsert_draft_skill_version_db,
)
from parampara.domain.generated import Kind4, Scope4
from parampara.telemetry.recorder import get_telemetry_bus
from parampara.tools.skill_lint import lint_skill_graph

MAX_NODE_EXECUTIONS = 25
MAX_REVISIONS = 3
_STEP_RE = re.compile(r"\b(s[0-9]{1,2})\b")


def _tick(state: CompileState) -> None:
    state.node_count += 1
    if state.node_count > MAX_NODE_EXECUTIONS:
        raise RuntimeError(f"Compiler exceeded hard cap of {MAX_NODE_EXECUTIONS} node executions")


def _affected_steps(state: CompileState) -> tuple[set[str], dict[str, list[str]]]:
    by_step: dict[str, list[str]] = {}
    for li in state.lint_issues:
        m = _STEP_RE.search(li.path) or _STEP_RE.search(li.message)
        if m:
            by_step.setdefault(m.group(1), []).append(f"{li.code}: {li.message}")
    if state.critic:
        for ci in state.critic.issues:
            m = _STEP_RE.search(ci.path) or _STEP_RE.search(ci.fix)
            if m:
                by_step.setdefault(m.group(1), []).append(f"{ci.severity}: {ci.fix}")
    if not by_step and state.segmentation:
        by_step = {
            f"s{s.order}": ["Re-check predicates and edge_checks"] for s in state.segmentation.steps
        }
    return set(by_step.keys()), by_step


async def _revise_once(
    state: CompileState, settings: Settings, is_demo: bool, llm_fn: LLMCallable
) -> None:
    sids, issues = _affected_steps(state)
    state.revision += 1
    _tick(state)
    await run_detail_steps(
        state, settings, only_step_ids=sids, issues_by_step=issues, llm_fn=llm_fn
    )
    _tick(state)
    run_assemble(state, is_demo=is_demo)
    _tick(state)
    run_lint(state)


async def run_compiler_graph(
    state: CompileState,
    settings: Settings,
    *,
    is_demo: bool = True,
    llm_fn: LLMCallable = generate,
) -> CompileState:
    """Run ingest -> segment -> detail -> assemble -> lint/critic/revise -> sop -> review."""
    _tick(state)
    await run_ingest(state, settings, llm_fn=llm_fn)
    _tick(state)
    await run_segment(state, settings, llm_fn=llm_fn)
    if not state.segmentation or not state.segmentation.steps:
        raise RuntimeError(state.segmentation.refusal_reason if state.segmentation else "No steps")
    _tick(state)
    await run_detail_steps(state, settings, llm_fn=llm_fn)
    _tick(state)
    run_assemble(state, is_demo=is_demo)
    _tick(state)
    run_lint(state)
    while True:
        if state.lint_issues and state.revision < MAX_REVISIONS:
            await _revise_once(state, settings, is_demo, llm_fn)
            continue
        _tick(state)
        await run_critic(state, settings, llm_fn=llm_fn)
        if state.critic and not state.critic.passed and state.revision < MAX_REVISIONS:
            await _revise_once(state, settings, is_demo, llm_fn)
            continue
        break
    _tick(state)
    await run_sop(state, settings, llm_fn=llm_fn)
    return state


async def persist_review_interrupt(
    database_url: str, *, state: CompileState, author_user_id: UUID
) -> UUID:
    """Checkpoint compile_run at awaiting_review and create draft skill_version (CR-006)."""
    if state.graph is None:
        raise RuntimeError("Missing draft graph at review interrupt")
    run_id = UUID(state.compile_run_id)
    critic_issues = state.critic.issues if state.critic else []
    await update_compile_run_db(
        database_url,
        run_id,
        status="awaiting_review",
        revision=state.revision,
        draft_graph=state.graph,
        lint_issues=state.lint_issues,
        critic_issues=critic_issues,
    )
    sv_id = await upsert_draft_skill_version_db(
        database_url,
        skill_id=UUID(state.skill_id),
        source_clip_id=UUID(state.clip_id),
        author_user_id=author_user_id,
        graph=state.graph,
    )
    get_telemetry_bus().record_trace(
        agent="compiler.review",
        kind=Kind4.handoff,
        summary=f"Draft ready for supervisor review (draft version {sv_id})",
        scope=Scope4(compile_run_id=run_id),
    )
    return sv_id


async def approve_compile_run(
    database_url: str, *, run_id: UUID, approver_user_id: UUID
) -> ApprovedVersionRecord:
    """Resume review interrupt: verify 0 lint issues, publish version, enqueue tts_hazards."""
    run = await get_compile_run_db(database_url, run_id)
    if run is None or run.draft_graph is None:
        raise ValueError("Compile run or draft graph not found")
    if issues := lint_skill_graph(run.draft_graph):
        raise ValueError(f"Cannot approve with {len(issues)} lint issue(s)")
    skill = await get_skill_db(database_url, run.skill_id)
    if skill is None:
        raise ValueError("Skill not found")
    approved = await approve_draft_skill_version_db(
        database_url,
        skill_id=skill.id,
        source_clip_id=run.source_clip_id,
        author_user_id=skill.created_by,
        approver_user_id=approver_user_id,
        graph=run.draft_graph,
    )
    await update_compile_run_db(
        database_url,
        run_id,
        status="approved",
        revision=run.revision,
        draft_graph=run.draft_graph,
        lint_issues=[],
        critic_issues=run.critic_issues,
    )
    sv_str = str(approved.skill_version_id)
    await enqueue_job(database_url, kind="tts_hazards", payload={"skill_version_id": sv_str})
    get_telemetry_bus().record_trace(
        agent="compiler.finalize",
        kind=Kind4.agent_end,
        summary=f"Approved v{approved.version} and enqueued tts_hazards",
        scope=Scope4(compile_run_id=run_id),
    )
    return approved
