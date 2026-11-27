"""Skill Compiler node functions (BUILD_PLAN 14.2-14.7, T-021)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any
from uuid import UUID

from parampara.agents.compiler.models import (
    CompileState,
    CriticReport,
    SegmentationResult,
    SegmentStep,
    SopResult,
    StepDetail,
)
from parampara.agents.llm import GatewayResult, Purpose, generate
from parampara.api.settings import Settings
from parampara.domain.generated import (
    CredentialPolicy,
    Kind4,
    LintIssue,
    Profile,
    Scope4,
)
from parampara.telemetry.recorder import get_telemetry_bus
from parampara.tools.assemble import assemble_skill_graph
from parampara.tools.skill_lint import lint_skill_graph

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"

LLMCallable = Callable[..., Awaitable[GatewayResult]]


def load_prompt(name: str) -> tuple[str, str]:
    """Load prompt markdown file and extract its prompt_version header."""
    text = (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")
    first = text.splitlines()[0].strip() if text else ""
    version = first.split(":", 1)[1].strip() if first.startswith("prompt_version:") else f"{name}-1"
    return text, version


def _scope(state: CompileState) -> Scope4:
    return Scope4(compile_run_id=UUID(state.compile_run_id))


def _trace(state: CompileState, agent: str, kind: Kind4, summary: str) -> None:
    get_telemetry_bus().record_trace(agent=agent, kind=kind, summary=summary, scope=_scope(state))


async def run_ingest(
    state: CompileState, settings: Settings, llm_fn: LLMCallable = generate
) -> CompileState:
    """Transcribe the master demonstration clip in Hindi."""
    _trace(state, "compiler.ingest", Kind4.agent_start, "Transcribing master clip")
    res = await llm_fn(
        agent="compiler.ingest",
        purpose="video_understanding",
        contents=[f"Transcribe clip {state.clip_id} verbatim in Hindi with timestamps."],
        settings=settings,
        scope=_scope(state),
    )
    state.transcript_hi = res.text or ""
    _trace(state, "compiler.ingest", Kind4.agent_end, "Transcript ready")
    return state


async def run_segment(
    state: CompileState, settings: Settings, llm_fn: LLMCallable = generate
) -> CompileState:
    """Segment the master demo into ordered steps, parts, zones, and tools."""
    prompt, ver = load_prompt("segmenter")
    _trace(state, "compiler.segment", Kind4.agent_start, "Segmenting steps, parts, and zones")
    res = await llm_fn(
        agent="compiler.segment",
        purpose="video_understanding",
        system=prompt,
        prompt_version=ver,
        contents=[f"Transcript:\n{state.transcript_hi or ''}"],
        response_schema=SegmentationResult,
        settings=settings,
        scope=_scope(state),
    )
    state.segmentation = res.parsed
    count = len(state.segmentation.steps) if state.segmentation else 0
    _trace(state, "compiler.segment", Kind4.agent_end, f"Segmented {count} steps")
    return state


async def _detail_one_step(
    state: CompileState,
    step: SegmentStep,
    vocab: dict[str, Any],
    issues: list[str],
    settings: Settings,
    llm_fn: LLMCallable,
) -> tuple[str, StepDetail]:
    prompt, ver = load_prompt("predicate_writer")
    step_id = f"s{step.order}"
    payload = {
        "step": step.model_dump(mode="json"),
        "vocabulary": vocab,
        "issues": issues,
    }
    res = await llm_fn(
        agent="compiler.detail",
        purpose="reasoning",
        system=prompt,
        prompt_version=ver,
        contents=[json.dumps(payload, ensure_ascii=False)],
        response_schema=StepDetail,
        settings=settings,
        scope=_scope(state),
    )
    return step_id, res.parsed


async def run_detail_steps(
    state: CompileState,
    settings: Settings,
    *,
    only_step_ids: set[str] | None = None,
    issues_by_step: dict[str, list[str]] | None = None,
    llm_fn: LLMCallable = generate,
) -> CompileState:
    """Fan out predicate_writer calls in parallel across selected steps."""
    if not state.segmentation:
        return state
    vocab = {
        "parts": [p.id for p in state.segmentation.parts],
        "zones": [z.id for z in state.segmentation.zones],
    }
    targets = [
        s
        for s in state.segmentation.steps
        if only_step_ids is None or f"s{s.order}" in only_step_ids
    ]
    _trace(state, "compiler.detail", Kind4.agent_start, f"Detailing {len(targets)} step(s)")
    pairs = await asyncio.gather(
        *[
            _detail_one_step(
                state,
                st,
                vocab,
                (issues_by_step or {}).get(f"s{st.order}", []),
                settings,
                llm_fn,
            )
            for st in targets
        ]
    )
    for sid, detail in pairs:
        state.step_details[sid] = detail
    _trace(state, "compiler.detail", Kind4.agent_end, f"Detailed {len(pairs)} step(s)")
    return state


def _build_steps_and_hazards(
    state: CompileState,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    assert state.segmentation is not None  # noqa: S101
    steps_raw: list[dict[str, Any]] = []
    hazards_raw: list[dict[str, Any]] = []
    for st in state.segmentation.steps:
        sid = f"s{st.order}"
        det = state.step_details.get(sid)
        steps_raw.append(
            {
                "id": sid,
                "order": st.order,
                "title": st.title.model_dump(mode="json"),
                "instruction": st.instruction.model_dump(mode="json"),
                "source_segment": {"start_ms": st.start_ms, "end_ms": st.end_ms},
                "success_predicates": [
                    p.model_dump(mode="json") for p in (det.success_predicates if det else [])
                ],
                "edge_checks": [
                    e.model_dump(mode="json") for e in (det.edge_checks if det else [])
                ],
                "common_errors": [
                    c.model_dump(mode="json") for c in (det.common_errors if det else [])
                ],
                "tips": [t.model_dump(mode="json") for t in (det.tips if det else [])],
                "expected_duration_s": max(1, (st.end_ms - st.start_ms) // 1000),
                "critical": bool(det.critical) if det else False,
            }
        )
        if det:
            hazards_raw.extend(h.model_dump(mode="json") for h in det.hazards)
    return steps_raw, hazards_raw


def run_assemble(state: CompileState, *, is_demo: bool = True) -> CompileState:
    """Deterministically assemble SkillGraph from segmentation and step details."""
    if state.segmentation is None:
        raise RuntimeError("Missing segmentation before assemble")
    steps_raw, hazards_raw = _build_steps_and_hazards(state)
    policy = CredentialPolicy(
        profile=Profile.demo if is_demo else Profile.production,
        min_consecutive_clean_runs=1 if is_demo else 3,
        mastery_threshold=0.5 if is_demo else 0.95,
        require_exam_mode=not is_demo,
        require_cosign=True,
    )
    state.graph = assemble_skill_graph(
        title=state.title.model_dump(mode="json"),
        summary=state.title.model_dump(mode="json"),
        domain=state.domain,
        parts=[p.model_dump(mode="json") for p in state.segmentation.parts],
        zones=[z.model_dump(mode="json") for z in state.segmentation.zones],
        steps=steps_raw,
        hazards=hazards_raw,
        tools_required=[t.model_dump(mode="json") for t in state.segmentation.tools_required],
        credential_policy=policy,
    )
    _trace(state, "compiler.assemble", Kind4.tool_result, f"Assembled {len(steps_raw)} steps")
    return state


def run_lint(state: CompileState) -> CompileState:
    """Run deterministic semantic linter over the assembled SkillGraph."""
    if state.graph is None:
        return state
    raw_issues = lint_skill_graph(state.graph)
    state.lint_issues = [LintIssue(path=i.path, code=i.code, message=i.message) for i in raw_issues]
    _trace(
        state,
        "compiler.lint",
        Kind4.verdict,
        f"Lint found {len(state.lint_issues)} issue(s)",
    )
    return state


async def run_critic(
    state: CompileState, settings: Settings, llm_fn: LLMCallable = generate
) -> CompileState:
    """Run the strict senior trainer critic over the draft SkillGraph."""
    prompt, ver = load_prompt("critic")
    if state.graph is None:
        raise RuntimeError("Missing graph before critic")
    _trace(state, "compiler.critic", Kind4.agent_start, "Reviewing draft SkillGraph")
    payload = {
        "graph": state.graph.model_dump(mode="json", exclude_none=True),
        "transcript_hi": state.transcript_hi or "",
    }
    res = await llm_fn(
        agent="compiler.critic",
        purpose="reasoning",
        system=prompt,
        prompt_version=ver,
        contents=[json.dumps(payload, ensure_ascii=False)],
        response_schema=CriticReport,
        settings=settings,
        scope=_scope(state),
    )
    state.critic = res.parsed
    passed = state.critic.passed if state.critic else False
    _trace(state, "compiler.critic", Kind4.verdict, f"Critic pass={passed}")
    return state


async def run_sop(
    state: CompileState, settings: Settings, llm_fn: LLMCallable = generate
) -> CompileState:
    """Generate the bilingual trainee skill summary card."""
    prompt, ver = load_prompt("sop_writer")
    if state.graph is None:
        raise RuntimeError("Missing graph before SOP")
    purpose: Purpose = "text_small"
    _trace(state, "compiler.sop", Kind4.agent_start, "Writing bilingual SOP summary")
    res = await llm_fn(
        agent="compiler.sop",
        purpose=purpose,
        system=prompt,
        prompt_version=ver,
        contents=[json.dumps(state.graph.model_dump(mode="json", exclude_none=True))],
        response_schema=SopResult,
        settings=settings,
        scope=_scope(state),
    )
    sop: SopResult = res.parsed
    state.graph.summary = sop.summary
    _trace(state, "compiler.sop", Kind4.agent_end, "SOP summary written")
    return state
