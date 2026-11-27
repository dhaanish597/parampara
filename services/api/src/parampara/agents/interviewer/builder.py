"""Tacit interviewer Live config and prompt builder (BUILD_PLAN 15.1-15.2, T-028)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from parampara.domain.generated import SkillGraph

PROMPT_PATH = Path(__file__).resolve().parent / "system.md"

INTERVIEWER_TOOLS: list[dict[str, Any]] = [
    {
        "name": "save_tip",
        "description": "Save a master's tacit knowledge tip onto a step of the draft Skill Graph.",
        "parameters": {
            "type": "object",
            "required": ["step_id", "tip_hi", "tip_en"],
            "properties": {
                "step_id": {"type": "string"},
                "tip_hi": {"type": "string"},
                "tip_en": {"type": "string"},
            },
        },
    },
    {
        "name": "end_interview",
        "description": "Finish the tacit interview after up to 5 tips or when the master stops.",
        "parameters": {
            "type": "object",
            "required": ["reason"],
            "properties": {"reason": {"type": "string"}},
        },
    },
]


def build_interviewer_instruction(*, graph: SkillGraph, master_name: str) -> str:
    """Render BUILD_PLAN 15.2 system instruction for the draft SkillGraph."""
    template = PROMPT_PATH.read_text(encoding="utf-8")
    lines = [
        f"- {s.id} ({'critical' if s.critical else 'normal'}): {s.title.hi} ({s.title.en})"
        for s in sorted(graph.steps, key=lambda x: x.order)
    ]
    return template.format(
        master_name=master_name,
        domain=graph.domain.value,
        title_hi=graph.title.hi,
        steps_compact="\n".join(lines),
    )


def build_interviewer_live_config(*, system_instruction: str, voice_name: str) -> dict[str, Any]:
    """Return audio-only Gemini Live config with compression and save_tip/end_interview tools."""
    return {
        "responseModalities": ["AUDIO"],
        "systemInstruction": system_instruction,
        "tools": [{"functionDeclarations": INTERVIEWER_TOOLS}],
        "inputAudioTranscription": {},
        "outputAudioTranscription": {},
        "contextWindowCompression": {
            "triggerTokens": 32000,
            "slidingWindow": {"targetTokens": 16000},
        },
        "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
    }
