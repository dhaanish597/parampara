"""Pydantic models for Skill Compiler state and LLM outputs (BUILD_PLAN 14.1-14.7)."""

from __future__ import annotations

from pydantic import BaseModel, Field

from parampara.domain.generated import (
    CommonError,
    CriticIssue,
    EdgeCheck,
    Hazard,
    LintIssue,
    LocalizedText,
    NamedItem,
    Part,
    Predicate,
    SkillGraph,
    Tip,
    Zone,
)


class SegmentStep(BaseModel):
    order: int
    title: LocalizedText
    instruction: LocalizedText
    start_ms: int
    end_ms: int
    master_quote_hi: str = ""


class SegmentationResult(BaseModel):
    steps: list[SegmentStep] = Field(default_factory=list)
    parts: list[Part] = Field(default_factory=list)
    zones: list[Zone] = Field(default_factory=list)
    tools_required: list[NamedItem] = Field(default_factory=list)
    refusal_reason: str | None = None


class StepDetail(BaseModel):
    success_predicates: list[Predicate] = Field(default_factory=list)
    edge_checks: list[EdgeCheck] = Field(default_factory=list)
    common_errors: list[CommonError] = Field(default_factory=list)
    hazards: list[Hazard] = Field(default_factory=list)
    tips: list[Tip] = Field(default_factory=list)
    critical: bool = False
    issue_note: str | None = None


class CriticReport(BaseModel):
    passed: bool = Field(alias="pass")
    issues: list[CriticIssue] = Field(default_factory=list)

    model_config = {"populate_by_name": True}


class FilledField(BaseModel):
    path: str
    hi: str


class SopResult(BaseModel):
    summary: LocalizedText
    filled: list[FilledField] = Field(default_factory=list)


class CompileState(BaseModel):
    compile_run_id: str
    skill_id: str
    clip_id: str
    domain: str = "electrical"
    title: LocalizedText = Field(
        default_factory=lambda: LocalizedText(en="Untitled Skill", hi="नया हुनर")
    )
    file_uri: str | None = None
    transcript_hi: str | None = None
    segmentation: SegmentationResult | None = None
    keyframes: dict[str, str] = Field(default_factory=dict)
    step_details: dict[str, StepDetail] = Field(default_factory=dict)
    graph: SkillGraph | None = None
    lint_issues: list[LintIssue] = Field(default_factory=list)
    critic: CriticReport | None = None
    revision: int = 0
    approved: bool = False
    node_count: int = 0
