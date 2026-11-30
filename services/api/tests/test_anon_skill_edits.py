"""Anonymous demo users cannot rewrite approved or seeded skill graphs (T-051 security review)."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import UUID, uuid4

import httpx

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.routes import compiler as compiler_routes
from parampara.api.routes import interviewer as interviewer_routes
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.db.repos.skill_versions import SkillVersionRow
from parampara.domain.generated import SkillGraph

ORG_ID = UUID(DEFAULT_DEMO_ORG_ID)
FIXTURES = Path(__file__).resolve().parents[3] / "contracts" / "fixtures"
GRAPH_JSON = json.loads((FIXTURES / "skill-graph.terminal-wiring.json").read_text())
TIP = {"step_id": "s1", "text": {"en": "Check the screw", "hi": "पेंच जाँचें"}}


def _user(*, anonymous: bool) -> CurrentUser:
    return CurrentUser(
        user_id=uuid4(),
        display_name="Judge (demo)",
        pseudonym="judge",
        memberships={ORG_ID: set(ALL_DEMO_ROLES)},
        is_anonymous=anonymous,
    )


def _client(user: CurrentUser) -> httpx.AsyncClient:
    settings = Settings.for_testing(database_url="postgresql://stub/db")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: user
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


def _stub_version(monkeypatch: Any, status: str) -> list[UUID]:
    saved: list[UUID] = []
    row = SkillVersionRow(
        id=uuid4(),
        skill_id=uuid4(),
        org_id=ORG_ID,
        slug="terminal-wiring",
        version=1,
        status=status,
        graph=SkillGraph.model_validate(GRAPH_JSON),
        author_user_id=uuid4(),
        created_at=datetime.now(UTC),
    )

    async def _get(_db: str, _vid: UUID) -> SkillVersionRow:
        return row

    async def _persist(_db: str, *, skill_version_id: UUID, graph: SkillGraph) -> None:
        saved.append(skill_version_id)

    monkeypatch.setattr(interviewer_routes, "get_skill_version", _get)
    monkeypatch.setattr(interviewer_routes, "_persist_tip_db", _persist)
    return saved


async def test_anonymous_user_cannot_add_tip_to_approved_version(monkeypatch: Any) -> None:
    saved = _stub_version(monkeypatch, status="approved")
    async with _client(_user(anonymous=True)) as c:
        res = await c.post(f"/v1/skill-versions/{uuid4()}/tips", json=TIP)
    assert res.status_code == 403 and res.json()["error"]["code"] == "demo_read_only"
    assert saved == []


async def test_anonymous_user_can_add_tip_to_draft(monkeypatch: Any) -> None:
    saved = _stub_version(monkeypatch, status="draft")
    async with _client(_user(anonymous=True)) as c:
        res = await c.post(f"/v1/skill-versions/{uuid4()}/tips", json=TIP)
    assert res.status_code == 200 and len(saved) == 1


async def test_master_can_still_add_tip_to_approved_version(monkeypatch: Any) -> None:
    saved = _stub_version(monkeypatch, status="approved")
    async with _client(_user(anonymous=False)) as c:
        res = await c.post(f"/v1/skill-versions/{uuid4()}/tips", json=TIP)
    assert res.status_code == 200 and len(saved) == 1


async def test_overlong_tip_text_is_rejected(monkeypatch: Any) -> None:
    saved = _stub_version(monkeypatch, status="draft")
    body = {"step_id": "s1", "text": {"en": "x" * 5000, "hi": "y"}}
    async with _client(_user(anonymous=False)) as c:
        res = await c.post(f"/v1/skill-versions/{uuid4()}/tips", json=body)
    assert res.status_code == 422 and saved == []


def _stub_run(monkeypatch: Any, skill_owner: UUID) -> list[str]:
    calls: list[str] = []
    run = SimpleNamespace(skill_id=uuid4(), source_clip_id=uuid4(), revision=1, critic_issues=[])
    skill = SimpleNamespace(id=run.skill_id, org_id=ORG_ID, created_by=skill_owner)

    async def _get_run(_db: str, _rid: UUID) -> Any:
        return run

    async def _get_skill(_db: str, _sid: UUID) -> Any:
        return skill

    async def _approve(_db: str, **_kw: Any) -> Any:
        calls.append("approve")
        return SimpleNamespace(
            skill_version_id=uuid4(),
            skill_id=run.skill_id,
            version=2,
            status="approved",
            graph_sha256="a" * 64,
        )

    monkeypatch.setattr(compiler_routes, "get_compile_run_db", _get_run)
    monkeypatch.setattr(compiler_routes, "get_skill_db", _get_skill)
    monkeypatch.setattr(compiler_routes, "approve_compile_run", _approve)
    return calls


async def test_anonymous_user_cannot_approve_over_seeded_skill(monkeypatch: Any) -> None:
    calls = _stub_run(monkeypatch, skill_owner=uuid4())
    async with _client(_user(anonymous=True)) as c:
        res = await c.post(f"/v1/compile-runs/{uuid4()}/approve")
        patch = await c.patch(f"/v1/compile-runs/{uuid4()}/draft", json={"graph": GRAPH_JSON})
    assert res.status_code == 403 and patch.status_code == 403
    assert calls == []


async def test_anonymous_user_can_approve_own_skill(monkeypatch: Any) -> None:
    judge = _user(anonymous=True)
    calls = _stub_run(monkeypatch, skill_owner=judge.user_id)
    async with _client(judge) as c:
        res = await c.post(f"/v1/compile-runs/{uuid4()}/approve")
    assert res.status_code == 200 and calls == ["approve"]


def _stub_create_skill(monkeypatch: Any, existing_owner: UUID | None = None) -> list[str]:
    slugs: list[str] = []

    async def _create(_db: str, *, org_id: UUID, slug: str, created_by: UUID) -> Any:
        slugs.append(slug)
        owner = existing_owner or created_by
        return SimpleNamespace(
            id=uuid4(), org_id=org_id, slug=slug, current_version=None, created_by=owner
        )

    monkeypatch.setattr(compiler_routes, "create_skill_db", _create)
    return slugs


async def test_each_anonymous_judge_gets_their_own_skill_for_the_same_slug(
    monkeypatch: Any,
) -> None:
    slugs = _stub_create_skill(monkeypatch)
    body = {"org_id": str(ORG_ID), "slug": "terminal-wiring"}
    for judge in (_user(anonymous=True), _user(anonymous=True)):
        async with _client(judge) as c:
            res = await c.post("/v1/skills", json=body)
        assert res.status_code == 200
    assert len(set(slugs)) == 2 and all(s.startswith("terminal-wiring-") for s in slugs)


async def test_anonymous_create_conflicting_with_another_owner_returns_409(
    monkeypatch: Any,
) -> None:
    _stub_create_skill(monkeypatch, existing_owner=uuid4())
    async with _client(_user(anonymous=True)) as c:
        res = await c.post("/v1/skills", json={"org_id": str(ORG_ID), "slug": "demo-skill"})
    assert res.status_code == 409 and res.json()["error"]["code"] == "slug_taken"
