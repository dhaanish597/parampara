"""Tests for Proof-of-Skill credential issuance, public lookup, and revocation (T-033)."""

from __future__ import annotations

import base64
import json
from typing import Any
from uuid import UUID, uuid4

import httpx
import psycopg
import pytest
from nacl.signing import SigningKey

from parampara.api.deps import ALL_DEMO_ROLES, CurrentUser, get_current_user
from parampara.api.main import create_app
from parampara.api.settings import DEFAULT_DEMO_ORG_ID, Settings, get_settings
from parampara.db.repos.skill_versions import DEMO_SKILL_VERSION_ID
from parampara.tools.vc import verify_credential

SUNITA_ID = UUID("20000000-0000-4000-8000-000000000002")
ARJUN_ID = UUID("20000000-0000-4000-8000-000000000004")


def _db_reachable(url: str) -> bool:
    if not url:
        return False
    try:
        with psycopg.connect(url, connect_timeout=1) as conn:
            conn.execute("SELECT 1")
        return True
    except psycopg.Error:
        return False


def _seed_eligible_trainee(db_url: str) -> UUID:
    uid = uuid4()
    sid = uuid4()
    summary = {"clean_run": True, "steps": [{"step_id": "s1", "errors": []}]}
    with psycopg.connect(db_url, autocommit=True) as conn:
        conn.execute(
            "INSERT INTO auth.users (id, email) VALUES (%s, %s)",
            (uid, f"cred-{uid.hex[:8]}@demo.parampara.app"),
        )
        conn.execute(
            "INSERT INTO profiles (id, display_name, pseudonym) VALUES (%s, %s, %s)",
            (uid, "Kavita (demo)", f"kavita_{uid.hex[:6]}"),
        )
        for step_id in ("s1", "s2", "s3", "s4", "s5", "s6"):
            conn.execute(
                "INSERT INTO mastery (user_id, skill_version_id, step_id, p_learned, observations) "
                "VALUES (%s, %s, %s, 0.85, 2)",
                (uid, DEMO_SKILL_VERSION_ID, step_id),
            )
        conn.execute(
            "INSERT INTO sessions (id, org_id, skill_version_id, trainee_user_id, mode, status, "
            "summary, live_model) VALUES (%s, %s, %s, %s, 'full', 'completed', %s::jsonb, 'm')",
            (sid, DEFAULT_DEMO_ORG_ID, DEMO_SKILL_VERSION_ID, uid, json.dumps(summary)),
        )
        conn.execute(
            "INSERT INTO step_events (session_id, step_id, type, t_ms, payload, frame_sha256) "
            "VALUES (%s, 's1', 'vlm_key', 1000, '{}'::jsonb, %s)",
            (sid, "a" * 64),
        )
    return uid


def _make_supervisor_app(db_url: str, seed_bytes: bytes) -> Any:
    settings = Settings.for_testing(
        database_url=db_url,
        issuer_did="did:web:localhost",
        issuer_ed25519_seed_b64=base64.b64encode(seed_bytes).decode("ascii"),
    )
    supervisor = CurrentUser(
        user_id=SUNITA_ID,
        display_name="Sunita (demo)",
        pseudonym="sunita_supervisor",
        memberships={UUID(DEFAULT_DEMO_ORG_ID): set(ALL_DEMO_ROLES)},
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_current_user] = lambda: supervisor
    return app


async def test_credential_policy_rejection_issuance_public_get_and_revoke() -> None:
    live_settings = Settings()
    if not _db_reachable(live_settings.database_url):
        pytest.skip("Local Supabase Postgres not reachable")
    seed_bytes = b"\x22" * 32
    app = _make_supervisor_app(live_settings.database_url, seed_bytes)
    eligible_uid = _seed_eligible_trainee(live_settings.database_url)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        rej = await c.post(
            "/v1/credentials",
            json={"user_id": str(ARJUN_ID), "skill_version_id": str(DEMO_SKILL_VERSION_ID)},
        )
        assert rej.status_code == 400 and rej.json()["error"]["code"] == "policy_not_met"
        ok = await c.post(
            "/v1/credentials",
            json={"user_id": str(eligible_uid), "skill_version_id": str(DEMO_SKILL_VERSION_ID)},
        )
        assert ok.status_code == 200, ok.text
        data = ok.json()
        assert data["status"] == "active"
        assert verify_credential(data["vc"], bytes(SigningKey(seed_bytes).verify_key)) is True
        pub = await c.get(f"/v1/credentials/{data['id']}")
        assert pub.status_code == 200 and pub.json()["status"] == "active"
        rev = await c.post(f"/v1/credentials/{data['id']}/revoke")
        assert rev.status_code == 200 and rev.json()["status"] == "revoked"
