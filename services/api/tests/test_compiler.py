"""Tests for Skill Compiler state graph, prompts, and compile-run routes (T-021)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import httpx
import psycopg
import pytest

from parampara.agents.compiler.graph import MAX_NODE_EXECUTIONS, run_compiler_graph
from parampara.agents.compiler.models import (
    CompileState,
    CriticReport,
    SegmentationResult,
    SegmentStep,
    SopResult,
    StepDetail,
)
from parampara.agents.llm import GatewayResult
from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.domain.generated import (
    CriticIssue,
    EdgeCheck,
    LocalizedText,
    Part,
    Predicate,
    Zone,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_GRAPH = json.loads(
    (REPO_ROOT / "contracts/fixtures/skill-graph.terminal-wiring.json").read_text(encoding="utf-8")
)
RAMESH_ID = UUID("20000000-0000-4000-8000-000000000001")


def _db_reachable(url: str) -> bool:
    if not url:
        return False
    try:
        with psycopg.connect(url, connect_timeout=1) as conn:
            conn.execute("SELECT 1")
        return True
    except psycopg.Error:
        return False


def _sample_segmentation() -> SegmentationResult:
    return SegmentationResult(
        steps=[
            SegmentStep(
                order=1,
                title=LocalizedText(en="Earth wire", hi="हरा तार जोड़ें"),
                instruction=LocalizedText(en="Insert green wire", hi="हरा तार PE में लगाएँ"),
                start_ms=0,
                end_ms=4000,
            ),
            SegmentStep(
                order=2,
                title=LocalizedText(en="Tighten screw", hi="पेंच कसें"),
                instruction=LocalizedText(en="Tighten terminal", hi="पेंच अच्छी तरह कसें"),
                start_ms=4500,
                end_ms=8000,
            ),
        ],
        parts=[
            Part(
                id="wire_earth",
                name=LocalizedText(en="Green wire", hi="हरा तार"),
                role="earth",
                colour_hint="green",
            )
        ],
        zones=[
            Zone(
                id="zone_PE",
                name=LocalizedText(en="PE terminal", hi="PE टर्मिनल"),
                calibration_prompt=LocalizedText(en="Tap PE", hi="PE पर टैप करें"),
            )
        ],
    )


def _sample_detail() -> StepDetail:
    return StepDetail(
        success_predicates=[
            Predicate.model_validate(
                {
                    "id": "p1",
                    "kind": "object_in_zone",
                    "description": "Green wire is inside PE terminal.",
                    "part_id": "wire_earth",
                    "zone_id": "zone_PE",
                }
            )
        ],
        edge_checks=[
            EdgeCheck.model_validate(
                {
                    "id": "ec1",
                    "kind": "part_in_zone",
                    "part_id": "wire_earth",
                    "zone_id": "zone_PE",
                    "min_dwell_ms": 1000,
                }
            )
        ],
    )


def _build_fake_llm() -> Any:
    critic_calls = 0

    async def fake_llm(**kwargs: Any) -> GatewayResult:
        nonlocal critic_calls
        agent = kwargs["agent"]
        if agent == "compiler.ingest":
            return GatewayResult("0:00 हरा तार PE में", None, None, None, "m", 10, 10, 10)
        if agent == "compiler.segment":
            return GatewayResult("{}", _sample_segmentation(), None, None, "m", 10, 10, 10)
        if agent == "compiler.detail":
            return GatewayResult("{}", _sample_detail(), None, None, "m", 10, 10, 10)
        if agent == "compiler.critic":
            critic_calls += 1
            rep = (
                CriticReport(
                    passed=False,
                    issues=[CriticIssue(path="steps[0].s1", severity="major", fix="Clarify s1")],
                )
                if critic_calls == 1
                else CriticReport(passed=True, issues=[])
            )
            return GatewayResult("{}", rep, None, None, "m", 10, 10, 10)
        sop = SopResult(
            summary=LocalizedText(en="2-step wiring task.", hi="दो कदम का सुरक्षित अभ्यास।")
        )
        return GatewayResult("{}", sop, None, None, "m", 10, 10, 10)

    return fake_llm


async def test_compiler_graph_runs_revision_loop_within_node_cap() -> None:
    state = CompileState(
        compile_run_id=str(uuid4()),
        skill_id=str(uuid4()),
        clip_id=str(uuid4()),
    )
    out = await run_compiler_graph(state, Settings.for_testing(), llm_fn=_build_fake_llm())
    assert out.graph is not None
    assert out.revision == 1
    assert out.lint_issues == []
    assert out.critic is not None and out.critic.passed is True
    assert out.node_count <= MAX_NODE_EXECUTIONS


async def test_compile_routes_draft_patch_lint_and_approve_db() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    clip_id = uuid4()
    with psycopg.connect(live_settings.database_url, autocommit=True) as conn:
        conn.execute(
            "INSERT INTO clips (id, org_id, owner_user_id, kind, storage_path, mime, blurred) "
            "VALUES (%s, %s, %s, 'demo', %s, 'video/mp4', true)",
            (clip_id, DEFAULT_DEMO_ORG_ID, RAMESH_ID, f"org/demo/{clip_id}.mp4"),
        )
    user = CurrentUser(
        user_id=RAMESH_ID,
        display_name="Ramesh (demo)",
        pseudonym="ramesh_master",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: live_settings
    app.dependency_overrides[get_current_user] = lambda: user
    slug = f"test-compile-{clip_id.hex[:6]}"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        sk = await c.post("/v1/skills", json={"org_id": DEFAULT_DEMO_ORG_ID, "slug": slug})
        assert sk.status_code == 200, sk.text
        skill_id = sk.json()["id"]
        cr = await c.post(f"/v1/skills/{skill_id}/compile", json={"source_clip_id": str(clip_id)})
        assert cr.status_code == 200, cr.text
        run_id = cr.json()["id"]
        patched = await c.patch(f"/v1/compile-runs/{run_id}/draft", json={"graph": FIXTURE_GRAPH})
        assert patched.status_code == 200 and patched.json()["lint_issues"] == []
        approved = await c.post(f"/v1/compile-runs/{run_id}/approve")
        assert approved.status_code == 200, approved.text
        assert approved.json()["status"] == "approved"
        assert len(approved.json()["graph_sha256"]) == 64
