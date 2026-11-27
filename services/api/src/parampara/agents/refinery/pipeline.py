"""Deterministic Data Refinery pipeline & LeRobot v3.0 writer (BUILD_PLAN 22.1-22.3, T-040)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from parampara.domain.generated import ConsentRecord, Scope, StepEvent, Type
from parampara.tools.scopes import effective_scopes

STATE_NAMES: list[str] = [
    *(f"left_{i}_{axis}" for i in range(21) for axis in ("x", "y", "z")),
    *(f"right_{i}_{axis}" for i in range(21) for axis in ("x", "y", "z")),
    "left_present",
    "right_present",
]

LEROBOT_FEATURES: dict[str, Any] = {
    "observation.images.ego": {
        "dtype": "video",
        "shape": [720, 1280, 3],
        "names": ["height", "width", "channels"],
    },
    "observation.state": {"dtype": "float32", "shape": [128], "names": STATE_NAMES},
    "action": {"dtype": "float32", "shape": [128], "names": STATE_NAMES},
    "step_index": {"dtype": "int64", "shape": [1], "names": None},
    "is_error": {"dtype": "bool", "shape": [1], "names": None},
    "is_correction": {"dtype": "bool", "shape": [1], "names": None},
}


@dataclass(frozen=True)
class CandidateEpisode:
    session_id: UUID
    clip_id: UUID | None
    clip_sha256: str
    contributor_user_id: UUID
    contributor_pseudonym: str
    role: str


@dataclass(frozen=True)
class ConsentedEpisode:
    candidate: CandidateEpisode
    consent_record_id: UUID
    consent_hash: str


@dataclass(frozen=True)
class ExportEpisode:
    episode_index: int
    session_id: str
    contributor_pseudonym: str
    consent_record_id: str
    consent_hash: str
    clip_sha256: str
    language_instruction: str
    frames: list[dict[str, Any]]
    server_blur_applied: bool = False


def build_state_vector(
    left_landmarks: list[tuple[float, float, float]] | None,
    right_landmarks: list[tuple[float, float, float]] | None,
) -> list[float]:
    """Build the exact 128-float observation.state vector (BUILD_PLAN 22.2)."""
    vec = [0.0] * 128
    if left_landmarks and len(left_landmarks) == 21:
        for i, (x, y, z) in enumerate(left_landmarks):
            vec[i * 3 : i * 3 + 3] = [float(x), float(y), float(z)]
        vec[126] = 1.0
    if right_landmarks and len(right_landmarks) == 21:
        for i, (x, y, z) in enumerate(right_landmarks):
            base = 63 + i * 3
            vec[base : base + 3] = [float(x), float(y), float(z)]
        vec[127] = 1.0
    return vec


def build_action_sequence(states: list[list[float]]) -> list[list[float]]:
    """Compute per-frame action = state[t+1] - state[t] (zeros on last frame & presence flags)."""
    actions: list[list[float]] = []
    for idx, cur in enumerate(states):
        if idx + 1 >= len(states):
            actions.append([0.0] * 128)
            continue
        nxt = states[idx + 1]
        delta = [round(nxt[j] - cur[j], 6) if j < 126 else 0.0 for j in range(128)]
        actions.append(delta)
    return actions


def align_step_flags(t_ms: int, events: list[StepEvent]) -> tuple[int, bool, bool]:
    """Compute (step_index, is_error, is_correction) at timestamp t_ms (BUILD_PLAN 22.2)."""
    step_idx = 0
    for ev in events:
        if ev.t_ms <= t_ms and ev.type == Type.started and ev.step_id and ev.step_id[1:].isdigit():
            step_idx = int(ev.step_id[1:])
    is_error = any(ev.type == Type.risk and abs(t_ms - ev.t_ms) <= 1000 for ev in events)
    is_correction = False
    for ev in events:
        if ev.type != Type.risk or t_ms < ev.t_ms:
            continue
        end_t = ev.t_ms + 10_000
        for later in events:
            if (
                later.t_ms >= ev.t_ms
                and later.step_id == ev.step_id
                and later.type == Type.completed
            ):
                end_t = min(end_t, later.t_ms)
                break
        if ev.t_ms <= t_ms <= end_t:
            is_correction = True
            break
    return step_idx, is_error, is_correction


def compute_quality_score(
    *,
    hand_presence_ratio: float,
    verified_steps: int,
    total_steps: int,
    laplacian_variance: float,
) -> float:
    """Compute episode quality score per BUILD_PLAN 22.2."""
    step_ratio = verified_steps / max(1, total_steps)
    sharpness = min(1.0, max(0.0, laplacian_variance) / 300.0)
    score = 0.4 * max(0.0, min(1.0, hand_presence_ratio)) + 0.3 * step_ratio + 0.3 * sharpness
    return round(score, 4)


def _latest_grant(
    records: list[ConsentRecord], cand: CandidateEpisode, required_scope: Scope
) -> ConsentRecord | None:
    matching = [
        r
        for r in records
        if r.subject_user_id == cand.contributor_user_id
        and r.action.value == "grant"
        and required_scope in r.scopes
        and (
            (cand.clip_id is not None and r.target.clip_id == cand.clip_id)
            or (cand.clip_id is None and r.target.session_id == cand.session_id)
        )
    ]
    return max(matching, key=lambda r: r.seq) if matching else None


def select_consented_episodes(
    records: list[ConsentRecord],
    candidates: list[CandidateEpisode],
    required_scope: Scope,
    *,
    at_time: datetime | None = None,
) -> list[ConsentedEpisode]:
    """Filter candidates to those holding active consent for required_scope."""
    selected: list[ConsentedEpisode] = []
    for cand in candidates:
        active = effective_scopes(
            records,
            clip_id=cand.clip_id,
            session_id=cand.session_id if cand.clip_id is None else None,
            owner_user_id=cand.contributor_user_id,
            at_time=at_time,
        )
        if required_scope not in active:
            continue
        latest = _latest_grant(records, cand, required_scope)
        if latest is None:
            continue
        selected.append(ConsentedEpisode(cand, latest.id, latest.hash))
    return selected


def _write_episode_artifacts(
    data_dir: Path, episodes: list[ExportEpisode]
) -> tuple[list[str], list[dict[str, Any]]]:
    ep_lines: list[str] = []
    prov: list[dict[str, Any]] = []
    for ep in episodes:
        ep_lines.append(
            json.dumps(
                {
                    "episode_index": ep.episode_index,
                    "tasks": [ep.language_instruction],
                    "length": len(ep.frames),
                    "server_blur_applied": ep.server_blur_applied,
                }
            )
        )
        (data_dir / f"episode_{ep.episode_index:06d}.json").write_text(
            json.dumps(ep.frames), encoding="utf-8"
        )
        prov.append(
            {
                "episode_index": ep.episode_index,
                "session_id": ep.session_id,
                "contributor_pseudonym": ep.contributor_pseudonym,
                "consent_record_id": ep.consent_record_id,
                "consent_hash": ep.consent_hash,
                "clip_sha256": ep.clip_sha256,
            }
        )
    return ep_lines, prov


def export_lerobot_v3_folder(
    out_dir: Path,
    episodes: list[ExportEpisode],
    *,
    fps: int = 30,
    robot_type: str = "human_hands_egocentric",
) -> Path:
    """Write a LeRobotDataset v3.0 directory plus provenance.json (BUILD_PLAN 22.3)."""
    meta_dir, data_dir = out_dir / "meta", out_dir / "data" / "chunk-000"
    meta_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)
    info = {
        "codebase_version": "v3.0",
        "robot_type": robot_type,
        "fps": fps,
        "total_episodes": len(episodes),
        "total_frames": sum(len(ep.frames) for ep in episodes),
        "features": LEROBOT_FEATURES,
    }
    (meta_dir / "info.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
    ep_lines, prov = _write_episode_artifacts(data_dir, episodes)
    (meta_dir / "episodes.jsonl").write_text("\n".join(ep_lines) + "\n", encoding="utf-8")
    (out_dir / "provenance.json").write_text(json.dumps(prov, indent=2), encoding="utf-8")
    return out_dir
