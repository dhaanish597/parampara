"""Refinery LLM agent for episode descriptions and data card checks (BUILD_PLAN 22.4, T-041)."""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from parampara.agents.llm import GatewayResult, generate
from parampara.api.settings import Settings
from parampara.domain.generated import Scope4

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"
TEMPLATE_PATH = Path(__file__).resolve().parent / "data_card.md.j2"
LLMCallable = Callable[..., Awaitable[GatewayResult]]


class EpisodeDescription(BaseModel):
    episode_index: int
    language_instruction: str
    episode_summary: str


class RefineryAgentOutput(BaseModel):
    episodes: list[EpisodeDescription] = Field(default_factory=list)
    card_missing: list[str] = Field(default_factory=list)


def render_data_card(
    *,
    name: str,
    skill_title: str,
    scope: str,
    fps: int,
    contributor_count: int,
    episode_count: int,
    hours: float,
) -> str:
    """Render the dataset data card from the Jinja-style template."""
    tpl = TEMPLATE_PATH.read_text(encoding="utf-8")
    return tpl.format(
        name=name,
        skill_title=skill_title,
        scope=scope,
        fps=fps,
        contributor_count=contributor_count,
        episode_count=episode_count,
        hours=hours,
    )


async def run_refinery_agent(
    *,
    dataset_id: UUID,
    skill_title: str,
    episode_inputs: list[dict[str, Any]],
    data_card_md: str,
    settings: Settings,
    llm_fn: LLMCallable = generate,
) -> RefineryAgentOutput:
    """Describe episodes and validate data card completeness; fail if fields are missing."""
    prompt_text = (PROMPTS_DIR / "refinery.md").read_text(encoding="utf-8")
    payload = {
        "skill_title": skill_title,
        "episodes": episode_inputs,
        "data_card_md": data_card_md,
    }
    res = await llm_fn(
        agent="refinery",
        purpose="text_small",
        system=prompt_text,
        prompt_version="refinery-1",
        contents=[json.dumps(payload, ensure_ascii=False)],
        response_schema=RefineryAgentOutput,
        settings=settings,
        scope=Scope4(dataset_id=dataset_id),
    )
    out: RefineryAgentOutput = res.parsed
    if out.card_missing:
        raise ValueError(f"Data card missing required fields: {', '.join(out.card_missing)}")
    return out
