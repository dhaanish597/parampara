"""Revoked consent hides episode video and blocks licensed downloads (T-051 security review)."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import httpx

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.errors import AppError
from parampara.api.main import create_app
from parampara.api.routes import datasets as datasets_routes
from parampara.api.routes import licences as licences_routes
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.domain.generated import Scope

ORG_ID = UUID(DEFAULT_DEMO_ORG_ID)
FIXTURES = Path(__file__).resolve().parents[3] / "contracts" / "fixtures"
EPISODE_META = json.loads((FIXTURES / "episode-meta.json").read_text())


def _client() -> httpx.AsyncClient:
    settings = Settings.for_testing(database_url="postgresql://stub/db")
    buyer = CurrentUser(
        user_id=uuid4(),
        display_name="Lab (demo)",
        pseudonym="lab",
        memberships={ORG_ID: set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: buyer
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


def _stub_episode(monkeypatch: Any, active: set[Scope]) -> None:
    row = {
        "session_id": uuid4(),
        "contributor_user_id": uuid4(),
        "meta": EPISODE_META,
        "export_path": "datasets/x",
        "scope": "robotics_research",
    }
    clip = {"id": uuid4(), "storage_path": "clips/a.webm", "finalized_at": datetime.now(UTC)}

    async def _load(_db: str, _ds: UUID, _idx: int) -> Any:
        return row, [], clip

    async def _consents(_db: str) -> list[Any]:
        return []

    async def _signed(**_kw: Any) -> str:
        return "https://signed.example/clip"

    monkeypatch.setattr(datasets_routes, "_load_episode", _load)
    monkeypatch.setattr(datasets_routes, "list_all_consents_db", _consents)
    monkeypatch.setattr(datasets_routes, "effective_scopes", lambda *_a, **_k: active)
    monkeypatch.setattr(datasets_routes, "create_signed_download_url", _signed)


async def test_preview_hides_video_after_consent_revoked(monkeypatch: Any) -> None:
    _stub_episode(monkeypatch, active={Scope.train_own_org})
    async with _client() as c:
        res = await c.get(f"/v1/datasets/{uuid4()}/episodes/0/preview")
    assert res.status_code == 200 and res.json()["video_url"] is None


async def test_preview_returns_video_while_consented(monkeypatch: Any) -> None:
    _stub_episode(monkeypatch, active={Scope.robotics_research})
    async with _client() as c:
        res = await c.get(f"/v1/datasets/{uuid4()}/episodes/0/preview")
    assert res.json()["video_url"] == "https://signed.example/clip"


async def test_download_rechecks_consent(monkeypatch: Any) -> None:
    checked: list[Scope] = []

    async def _row(_url: str, lid: UUID) -> dict[str, Any]:
        return {
            "id": lid,
            "dataset_id": uuid4(),
            "buyer_org_id": ORG_ID,
            "watermark_id": "wm",
            "terms": {"scope": "robotics_research"},
            "export_path": "datasets/x",
        }

    async def _verify(_url: str, _ds: UUID, scope: Scope) -> None:
        checked.append(scope)
        raise AppError(status_code=409, code="consent_changed", message="Consent changed")

    monkeypatch.setattr(licences_routes, "_load_licence_row", _row)
    monkeypatch.setattr(licences_routes, "verify_licence_consent", _verify)
    async with _client() as c:
        res = await c.get(f"/v1/licences/{uuid4()}/download")
    assert res.status_code == 409 and res.json()["error"]["code"] == "consent_changed"
    assert checked == [Scope.robotics_research]
