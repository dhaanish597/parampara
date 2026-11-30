"""Idempotent full demo seed for Parampara (BUILD_PLAN 11.5, T-048)."""

from __future__ import annotations

import hashlib
import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

import psycopg

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services" / "api" / "src"))

from parampara.domain.generated import Action, ConsentRecord, Scope, Target  # noqa: E402
from parampara.tools.ledger import GENESIS_HASH, compute_consent_hash, purpose_for_scopes  # noqa: E402

FIXTURE_GRAPH = ROOT / "contracts" / "fixtures" / "skill-graph.terminal-wiring.json"
FIXTURE_VC = ROOT / "contracts" / "fixtures" / "credential.json"

PLATFORM_ORG_ID = UUID("10000000-0000-4000-8000-000000000001")
DEMO_ORG_ID = UUID("10000000-0000-4000-8000-000000000002")
LAB_ORG_ID = UUID("10000000-0000-4000-8000-000000000003")

RAMESH_ID = UUID("20000000-0000-4000-8000-000000000001")
SUNITA_ID = UUID("20000000-0000-4000-8000-000000000002")
POOJA_ID = UUID("20000000-0000-4000-8000-000000000003")
ARJUN_ID = UUID("20000000-0000-4000-8000-000000000004")
OWNER_ID = UUID("20000000-0000-4000-8000-000000000005")
LAB_BUYER_ID = UUID("20000000-0000-4000-8000-000000000006")

DEMO_USERS = [
    (RAMESH_ID, "Ramesh (demo)", "ramesh_master", "master", DEMO_ORG_ID, "ramesh@demo.parampara.app", "ramesh@upi"),
    (SUNITA_ID, "Sunita (demo)", "sunita_sup", "supervisor", DEMO_ORG_ID, "sunita@demo.parampara.app", "sunita@upi"),
    (POOJA_ID, "Pooja (demo)", "pooja_trainee", "trainee", DEMO_ORG_ID, "pooja@demo.parampara.app", "pooja@upi"),
    (ARJUN_ID, "Arjun (demo)", "arjun_trainee", "trainee", DEMO_ORG_ID, "arjun@demo.parampara.app", "arjun@upi"),
    (OWNER_ID, "Owner (demo)", "indore_owner", "owner", DEMO_ORG_ID, "owner@demo.parampara.app", None),
    (LAB_BUYER_ID, "Lab Buyer (demo)", "demo_lab_buyer", "lab_buyer", LAB_ORG_ID, "lab@demo.parampara.app", None),
]

DEMO_SKILL_ID = UUID("30000000-0000-4000-8000-000000000001")
DEMO_SKILL_VERSION_ID = UUID("30000000-0000-4000-8000-000000000002")
SESSION_1_ID = UUID("40000000-0000-4000-8000-000000000001")
SESSION_2_ID = UUID("40000000-0000-4000-8000-000000000002")
CREDENTIAL_1_ID = UUID("70000000-0000-4000-8000-000000000001")
CONSENT_1_ID = UUID("75000000-0000-4000-8000-000000000001")
CONSENT_2_ID = UUID("75000000-0000-4000-8000-000000000002")
DATASET_1_ID = UUID("80000000-0000-4000-8000-000000000001")
LICENCE_1_ID = UUID("90000000-0000-4000-8000-000000000001")


def _seed_orgs_and_users(cur: Any) -> None:
    cur.execute(
        """
        insert into orgs (id, name, city, kind, is_demo) values
          (%s, 'Parampara', 'Indore', 'platform', false),
          (%s, 'Indore Electrical Training Centre (Demo)', 'Indore', 'training_centre', true),
          (%s, 'Demo Robotics Lab', 'Bengaluru', 'lab', true)
        on conflict (id) do nothing
        """,
        (PLATFORM_ORG_ID, DEMO_ORG_ID, LAB_ORG_ID),
    )
    for uid, name, pseudonym, role, org_id, email, upi in DEMO_USERS:
        cur.execute(
            "insert into auth.users (id, email) values (%s, %s) on conflict (id) do nothing",
            (uid, email),
        )
        cur.execute(
            "insert into profiles (id, display_name, pseudonym, preferred_lang, upi_vpa) "
            "values (%s, %s, %s, 'hi', %s) on conflict (id) do nothing",
            (uid, name, pseudonym, upi),
        )
        cur.execute(
            "insert into memberships (org_id, user_id, role) "
            "values (%s, %s, %s::member_role) on conflict do nothing",
            (org_id, uid, role),
        )


def _seed_skill_and_sessions(cur: Any) -> None:
    graph_text = FIXTURE_GRAPH.read_text(encoding="utf-8")
    graph_sha = hashlib.sha256(graph_text.encode("utf-8")).hexdigest()
    cur.execute(
        "insert into skills (id, org_id, slug, current_version, created_by) "
        "values (%s, %s, 'terminal-wiring', 1, %s) on conflict (org_id, slug) do nothing",
        (DEMO_SKILL_ID, DEMO_ORG_ID, RAMESH_ID),
    )
    cur.execute(
        "insert into skill_versions "
        "(id, skill_id, version, status, graph, author_user_id, approved_by, approved_at, graph_sha256) "
        "values (%s, %s, 1, 'approved', %s::jsonb, %s, %s, now(), %s) on conflict (skill_id, version) do nothing",
        (DEMO_SKILL_VERSION_ID, DEMO_SKILL_ID, json.dumps(json.loads(graph_text)), RAMESH_ID, SUNITA_ID, graph_sha),
    )
    sum1 = {"session_id": str(SESSION_1_ID), "status": "completed", "mode": "full", "clean_run": False, "steps": []}
    sum2 = {"session_id": str(SESSION_2_ID), "status": "completed", "mode": "exam", "clean_run": True, "steps": []}
    for sid, mode, summary in ((SESSION_1_ID, "full", sum1), (SESSION_2_ID, "exam", sum2)):
        cur.execute(
            "insert into sessions (id, org_id, skill_version_id, trainee_user_id, mode, status, "
            "summary, live_model, ended_at) values (%s, %s, %s, %s, %s::session_mode, 'completed', "
            "%s::jsonb, 'gemini-live-demo', now()) on conflict (id) do nothing",
            (sid, DEMO_ORG_ID, DEMO_SKILL_VERSION_ID, POOJA_ID, mode, json.dumps(summary)),
        )
    cur.execute("select count(*) from step_events where session_id = %s", (SESSION_1_ID,))
    if cur.fetchone()[0] == 0:
        cur.execute(
            "insert into step_events (session_id, step_id, type, t_ms, payload) values "
            "(%s, 's3', 'risk', 2400, '{\"hazard_id\":\"h_phase_in_n\"}'::jsonb), "
            "(%s, 's3', 'completed', 5800, '{}'::jsonb)",
            (SESSION_1_ID, SESSION_1_ID),
        )
    for step_id in ("s1", "s2", "s3", "s4", "s5", "s6"):
        cur.execute(
            "insert into mastery (user_id, skill_version_id, step_id, p_learned, observations) "
            "values (%s, %s, %s, 0.92, 2) on conflict (user_id, skill_version_id, step_id) do nothing",
            (POOJA_ID, DEMO_SKILL_VERSION_ID, step_id),
        )


def _build_signed_demo_vc() -> dict[str, Any]:
    import base64

    from nacl.signing import SigningKey

    from parampara.api.settings import get_settings
    from parampara.tools.vc import sign_credential

    raw = json.loads(FIXTURE_VC.read_text(encoding="utf-8"))
    raw.pop("proof", None)
    s = get_settings()
    if not s.issuer_ed25519_seed_b64:
        return json.loads(FIXTURE_VC.read_text(encoding="utf-8"))
    raw["issuer"]["id"] = s.issuer_did
    origin = s.public_web_origin.rstrip("/")
    raw["@context"] = ["https://www.w3.org/ns/credentials/v2", f"{origin}/contexts/skill/v1.jsonld"]
    raw["id"] = f"{origin}/credentials/{CREDENTIAL_1_ID}"
    seed = base64.b64decode(s.issuer_ed25519_seed_b64)
    return sign_credential(
        unsigned_vc=raw,
        signing_key=SigningKey(seed),
        verification_method=f"{s.issuer_did}#{s.issuer_key_id}",
        created=datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
    )


def _seed_credential_and_consents(cur: Any) -> None:
    vc_data = _build_signed_demo_vc()
    cur.execute(
        "insert into credentials (id, subject_user_id, skill_version_id, vc, status, "
        "evidence_root, cosigned_by) values (%s, %s, %s, %s::jsonb, 'active', %s, %s) "
        "on conflict (id) do update set vc = excluded.vc",
        (CREDENTIAL_1_ID, POOJA_ID, DEMO_SKILL_VERSION_ID, json.dumps(vc_data), "a" * 64, SUNITA_ID),
    )
    scopes = [Scope.robotics_research, Scope.train_own_org]
    purpose, now = purpose_for_scopes(scopes), datetime.now(UTC).replace(microsecond=0)
    for cid, sid in ((CONSENT_1_ID, SESSION_1_ID), (CONSENT_2_ID, SESSION_2_ID)):
        cur.execute("select 1 from consent_records where id = %s", (cid,))
        if cur.fetchone() is not None:
            continue
        cur.execute("select last_seq, last_hash from consent_chain_head where id = 1 for update")
        last_seq, prev_hash = cur.fetchone()
        seq = int(last_seq) + 1
        draft = ConsentRecord(
            id=cid, seq=seq, subject_user_id=POOJA_ID, action=Action.grant,
            target=Target(clip_id=None, session_id=sid), scopes=scopes, purpose=purpose,
            expires_at=None, notice_version="consent-notice-v1", comprehension_passed=True,
            created_at=now, prev_hash=str(prev_hash), hash=GENESIS_HASH,
        )
        rec_hash = compute_consent_hash(draft)
        cur.execute(
            "insert into consent_records (id, seq, subject_user_id, action, session_id, scopes, "
            "purpose, notice_version, comprehension_passed, prev_hash, hash, created_at) "
            "values (%s, %s, %s, 'grant', %s, %s, %s, 'consent-notice-v1', true, %s, %s, %s)",
            (cid, seq, POOJA_ID, sid, [s.value for s in scopes], purpose, prev_hash, rec_hash, now),
        )
        cur.execute(
            "update consent_chain_head set last_seq = %s, last_hash = %s where id = 1",
            (seq, rec_hash),
        )


def _seed_dataset_and_episodes(cur: Any) -> None:
    card = "# Demo Dataset Card\n\nSeeded robotics_research dataset for terminal-wiring (Demo data)."
    cur.execute(
        "insert into datasets (id, skill_version_id, scope, name, episode_count, hours, "
        "export_path, data_card_md) values (%s, %s, 'robotics_research', "
        "'Terminal Wiring (Demo)', 2, 0.05, 'datasets/demo/', %s) on conflict (id) do nothing",
        (DATASET_1_ID, DEMO_SKILL_VERSION_ID, card),
    )
    for idx, (sid, cid) in enumerate(((SESSION_1_ID, CONSENT_1_ID), (SESSION_2_ID, CONSENT_2_ID))):
        meta = {
            "episode_index": idx,
            "session_id": str(sid),
            "contributor_pseudonym": "pooja_trainee",
            "role": "trainee",
            "consent_record_hash": "b" * 64,
            "steps": 6,
            "errors": 1 if idx == 0 else 0,
            "corrections": 1 if idx == 0 else 0,
            "quality": 0.92,
            "duration_ms": 90000,
            "language_instruction": "Wire the 3-way terminal block safely.",
        }
        cur.execute(
            "insert into dataset_episodes (dataset_id, episode_index, session_id, "
            "contributor_user_id, role, consent_record_id, meta) "
            "values (%s, %s, %s, %s, 'trainee', %s, %s::jsonb) on conflict do nothing",
            (DATASET_1_ID, idx, sid, POOJA_ID, cid, json.dumps(meta)),
        )


def _seed_licence_and_payout(cur: Any) -> None:
    terms = {
        "scope": "robotics_research",
        "no_individual_productivity_scoring": True,
        "no_biometric_identification": True,
        "attribution_required": True,
        "term_months": 12,
    }
    cur.execute(
        "insert into licences (id, dataset_id, buyer_org_id, price_paise, terms, watermark_id, "
        "created_by) values (%s, %s, %s, 1000000, %s::jsonb, 'lic_DEMOSEED0001', %s) "
        "on conflict (id) do nothing",
        (LICENCE_1_ID, DATASET_1_ID, LAB_ORG_ID, json.dumps(terms), LAB_BUYER_ID),
    )
    re_id = UUID("91000000-0000-4000-8000-000000000001")
    basis = json.dumps({"share": "50pct_of_65pct"})
    cur.execute(
        "insert into royalty_events (id, licence_id, role, beneficiary_user_id, amount_paise, basis) "
        "values (%s, %s, 'master', %s, 325000, %s::jsonb) on conflict (id) do nothing",
        (re_id, LICENCE_1_ID, RAMESH_ID, basis),
    )
    cur.execute(
        "insert into payouts (id, royalty_event_id, provider, provider_ref, status) "
        "values (%s, %s, 'simulated', 'SIM-DEMOSEED', 'processed') on conflict (id) do nothing",
        (UUID("92000000-0000-4000-8000-000000000001"), re_id),
    )


def seed(database_url: str) -> None:
    """Apply full idempotent demo seed (BUILD_PLAN 11.5)."""
    with psycopg.connect(database_url, autocommit=False) as conn, conn.cursor() as cur:
        _seed_orgs_and_users(cur)
        _seed_skill_and_sessions(cur)
        _seed_credential_and_consents(cur)
        _seed_dataset_and_episodes(cur)
        _seed_licence_and_payout(cur)
        conn.commit()


if __name__ == "__main__":
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is required")
    seed(url)
    print("Full demo seed applied cleanly.")
