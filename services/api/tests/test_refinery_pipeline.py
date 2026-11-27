"""Tests for deterministic Data Refinery pipeline and LeRobot v3.0 export (T-040)."""

from __future__ import annotations

import json
from pathlib import Path
from uuid import uuid4

from parampara.agents.refinery.pipeline import (
    STATE_NAMES,
    CandidateEpisode,
    ExportEpisode,
    align_step_flags,
    build_action_sequence,
    build_state_vector,
    compute_quality_score,
    export_lerobot_v3_folder,
    select_consented_episodes,
)
from parampara.domain.generated import Action, Scope, StepEvent, Type
from parampara.tools.ledger import InMemoryConsentLedger


def test_state_and_action_vectors_follow_128_dim_layout() -> None:
    assert len(STATE_NAMES) == 128
    left0 = [(0.1, 0.2, 0.0) for _ in range(21)]
    left1 = [(0.2, 0.2, 0.0) for _ in range(21)]
    s0 = build_state_vector(left0, None)
    s1 = build_state_vector(left1, None)
    assert len(s0) == 128 and s0[126] == 1.0 and s0[127] == 0.0
    actions = build_action_sequence([s0, s1])
    assert len(actions) == 2
    assert abs(actions[0][0] - 0.1) < 1e-6
    assert actions[0][126] == 0.0 and actions[0][127] == 0.0
    assert all(v == 0.0 for v in actions[1])


def test_align_step_flags_and_quality_score() -> None:
    sid = uuid4()
    events = [
        StepEvent(session_id=sid, step_id="s2", type=Type.started, t_ms=1000, payload={}),
        StepEvent(session_id=sid, step_id="s2", type=Type.risk, t_ms=3000, payload={}),
        StepEvent(session_id=sid, step_id="s2", type=Type.completed, t_ms=6000, payload={}),
    ]
    idx, is_err, is_corr = align_step_flags(3500, events)
    assert idx == 2 and is_err is True and is_corr is True
    _, is_err2, is_corr2 = align_step_flags(5000, events)
    assert is_err2 is False and is_corr2 is True
    score = compute_quality_score(
        hand_presence_ratio=0.9, verified_steps=6, total_steps=6, laplacian_variance=300.0
    )
    assert score == 0.96


async def test_select_consented_episodes_excludes_revoked() -> None:
    ledger = InMemoryConsentLedger()
    u1, u2, c1, c2 = uuid4(), uuid4(), uuid4(), uuid4()
    for uid, cid in ((u1, c1), (u2, c2)):
        await ledger.append(
            subject_user_id=uid,
            action=Action.grant,
            clip_id=cid,
            session_id=None,
            scopes=[Scope.robotics_research],
            expires_at=None,
            notice_version="consent-notice-v1",
            comprehension_passed=True,
        )
    await ledger.append(
        subject_user_id=u2,
        action=Action.revoke,
        clip_id=c2,
        session_id=None,
        scopes=[Scope.robotics_research],
        expires_at=None,
        notice_version="consent-notice-v1",
        comprehension_passed=True,
    )
    cands = [
        CandidateEpisode(uuid4(), c1, "a" * 64, u1, "worker_1", "trainee"),
        CandidateEpisode(uuid4(), c2, "b" * 64, u2, "worker_2", "trainee"),
    ]
    selected = select_consented_episodes(ledger.all_records(), cands, Scope.robotics_research)
    assert len(selected) == 1 and selected[0].candidate.contributor_pseudonym == "worker_1"


def test_export_lerobot_v3_folder_writes_schema_and_provenance(tmp_path: Path) -> None:
    out = export_lerobot_v3_folder(
        tmp_path / "ds",
        [
            ExportEpisode(
                episode_index=0,
                session_id=str(uuid4()),
                contributor_pseudonym="worker_1",
                consent_record_id=str(uuid4()),
                consent_hash="c" * 64,
                clip_sha256="a" * 64,
                language_instruction="Wire the 3-way terminal block safely.",
                frames=[{"observation.state": [0.0] * 128, "action": [0.0] * 128}],
            )
        ],
    )
    info = json.loads((out / "meta/info.json").read_text(encoding="utf-8"))
    assert info["codebase_version"] == "v3.0"
    assert info["robot_type"] == "human_hands_egocentric"
    assert info["features"]["observation.state"]["shape"] == [128]
    prov = json.loads((out / "provenance.json").read_text(encoding="utf-8"))
    assert prov[0]["contributor_pseudonym"] == "worker_1"
