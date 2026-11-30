"""Anonymous demo users cannot damage shared demo data (T-051 security review)."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import UUID, uuid4

import httpx

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.routes import credentials as credentials_routes
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings

ORG_ID = UUID(DEFAULT_DEMO_ORG_ID)
FIXTURES = Path(__file__).resolve().parents[3] / "contracts" / "fixtures"
SAMPLE_VC = json.loads((FIXTURES / "credential.json").read_text())


def _user(*, anonymous: bool) -> CurrentUser:
    return CurrentUser(
        user_id=uuid4(),
        display_name="Judge (demo)",
        pseudonym="judge",
        memberships={ORG_ID: set(ALL_DEMO_ROLES)},
        is_anonymous=anonymous,
    )


def _app(user: CurrentUser) -> Any:
    settings = Settings.for_testing(database_url="postgresql://stub/db")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: user
    return app


def _client(app: Any) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


def _stub_credential(monkeypatch: Any, subject: UUID) -> list[UUID]:
    revoked: list[UUID] = []
    cred = SimpleNamespace(id=uuid4(), subject_user_id=subject, skill_version_id=uuid4())

    async def _get(_db: str, _cid: UUID) -> Any:
        return SimpleNamespace(**vars(cred), status="active", vc=SAMPLE_VC)

    async def _ctx(_db: str, **_kw: Any) -> Any:
        return SimpleNamespace(org_id=ORG_ID)

    async def _revoke(_db: str, cid: UUID) -> Any:
        revoked.append(cid)
        return SimpleNamespace(id=cid, status="revoked", vc=SAMPLE_VC)

    monkeypatch.setattr(credentials_routes, "get_credential_db", _get)
    monkeypatch.setattr(credentials_routes, "load_issuance_context_db", _ctx)
    monkeypatch.setattr(credentials_routes, "revoke_credential_db", _revoke)
    return revoked


async def test_anonymous_user_cannot_revoke_someone_elses_credential(monkeypatch: Any) -> None:
    revoked = _stub_credential(monkeypatch, subject=uuid4())
    async with _client(_app(_user(anonymous=True))) as c:
        res = await c.post(f"/v1/credentials/{uuid4()}/revoke")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"
    assert revoked == []


async def test_anonymous_user_can_revoke_own_credential(monkeypatch: Any) -> None:
    judge = _user(anonymous=True)
    revoked = _stub_credential(monkeypatch, subject=judge.user_id)
    async with _client(_app(judge)) as c:
        res = await c.post(f"/v1/credentials/{uuid4()}/revoke")
    assert res.status_code == 200 and len(revoked) == 1


async def test_supervisor_can_still_revoke_any_credential(monkeypatch: Any) -> None:
    revoked = _stub_credential(monkeypatch, subject=uuid4())
    async with _client(_app(_user(anonymous=False))) as c:
        res = await c.post(f"/v1/credentials/{uuid4()}/revoke")
    assert res.status_code == 200 and len(revoked) == 1
