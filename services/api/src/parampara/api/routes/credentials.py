"""Proof-of-Skill credential issuance, lookup, and revocation routes (BUILD_PLAN 20.4, T-033)."""

from __future__ import annotations

import base64
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends
from nacl.signing import SigningKey
from pydantic import BaseModel

from parampara.api.deps import CurrentUser, ensure_profile_exists, get_current_user, require_role
from parampara.api.errors import AppError
from parampara.api.settings import Settings, get_settings
from parampara.db.pool import resolve_database_url
from parampara.db.repos.credentials import (
    CredentialIssuanceContext,
    get_credential_db,
    insert_credential_db,
    load_issuance_context_db,
    revoke_credential_db,
)
from parampara.domain.generated import ProofOfSkillCredential
from parampara.tools.bkt import P_L0, check_credential_eligibility
from parampara.tools.merkle import MERKLE_ALGORITHM, merkle_root_hex
from parampara.tools.vc import sign_credential

router = APIRouter(prefix="/v1")


class IssueCredentialRequest(BaseModel):
    user_id: UUID
    skill_version_id: UUID


class CredentialRecordResponse(BaseModel):
    id: UUID
    status: str
    vc: ProofOfSkillCredential


def _build_subject_payload(
    ctx: CredentialIssuanceContext, cosigner_name: str, evidence_root: str
) -> dict[str, Any]:
    step_ids = [s.id for s in ctx.graph.steps]
    mastery_min = min((ctx.mastery_by_step.get(s, P_L0) for s in step_ids), default=P_L0)
    clean_runs = sum(1 for r in ctx.recent_runs if r.clean_run)
    final_mode = ctx.recent_runs[-1].mode if ctx.recent_runs else "full"
    return {
        "id": f"urn:parampara:worker:{ctx.subject_pseudonym}",
        "name": ctx.subject_name,
        "skill": {
            "id": str(ctx.skill_id),
            "version": ctx.skill_version,
            "title": ctx.graph.title.model_dump(mode="json"),
            "domain": ctx.graph.domain.value,
        },
        "master": {"name": ctx.master_name, "lineage": ctx.lineage},
        "performance": {
            "clean_runs": clean_runs,
            "sessions": ctx.total_sessions,
            "mastery_min": round(mastery_min, 4),
            "mode_of_final_run": final_mode,
            "errors_in_final_run": ctx.errors_in_final_run,
        },
        "evidence": {
            "merkle_root": evidence_root,
            "item_count": len(ctx.evidence_hashes),
            "algorithm": MERKLE_ALGORITHM,
        },
        "policy": ctx.graph.credential_policy.model_dump(mode="json"),
        "cosigned_by": {"name": cosigner_name, "role": "supervisor"},
        "org": {"name": ctx.org_name, "city": ctx.org_city},
    }


def _sign_and_validate_vc(
    *,
    cred_id: UUID,
    ctx: CredentialIssuanceContext,
    cosigner_name: str,
    evidence_root: str,
    settings: Settings,
) -> ProofOfSkillCredential:
    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    origin = settings.public_web_origin.rstrip("/")
    unsigned = {
        "@context": ["https://www.w3.org/ns/credentials/v2", f"{origin}/contexts/skill/v1.jsonld"],
        "id": f"{origin}/credentials/{cred_id}",
        "type": ["VerifiableCredential", "ProofOfSkillCredential"],
        "issuer": {"id": settings.issuer_did, "name": "Parampara"},
        "validFrom": now_iso,
        "credentialSubject": _build_subject_payload(ctx, cosigner_name, evidence_root),
    }
    seed = base64.b64decode(settings.issuer_ed25519_seed_b64)
    signed_dict = sign_credential(
        unsigned_vc=unsigned,
        signing_key=SigningKey(seed),
        verification_method=f"{settings.issuer_did}#{settings.issuer_key_id}",
        created=now_iso,
    )
    return ProofOfSkillCredential.model_validate(signed_dict)


def _assert_eligible(ctx: CredentialIssuanceContext) -> None:
    eligible, reasons = check_credential_eligibility(
        p_by_step=ctx.mastery_by_step,
        step_ids=[s.id for s in ctx.graph.steps],
        recent_runs=ctx.recent_runs,
        policy=ctx.graph.credential_policy,
    )
    if not ctx.evidence_hashes:
        reasons.append("No verified evidence items (clip or vlm_key frame) found for clean runs")
    if not eligible or not ctx.evidence_hashes:
        raise AppError(
            status_code=400,
            code="policy_not_met",
            message="Credential policy requirements are not yet met",
            details={"reasons": reasons},
        )


@router.post("/credentials", response_model=CredentialRecordResponse)
async def issue_credential(
    body: IssueCredentialRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CredentialRecordResponse:
    ensure_profile_exists(user)
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    ctx = await load_issuance_context_db(
        db_url, user_id=body.user_id, skill_version_id=body.skill_version_id
    )
    if ctx is None:
        raise AppError(status_code=404, code="not_found", message="User or skill version not found")
    require_role(user, ctx.org_id, {"supervisor", "owner"})
    _assert_eligible(ctx)
    cred_id, evidence_root = uuid4(), merkle_root_hex(ctx.evidence_hashes)
    vc = _sign_and_validate_vc(
        cred_id=cred_id,
        ctx=ctx,
        cosigner_name=user.display_name,
        evidence_root=evidence_root,
        settings=settings,
    )
    stored = await insert_credential_db(
        db_url,
        credential_id=cred_id,
        subject_user_id=body.user_id,
        skill_version_id=body.skill_version_id,
        vc=vc,
        evidence_root=evidence_root,
        cosigned_by=user.user_id,
    )
    return CredentialRecordResponse(id=stored.id, status=stored.status, vc=stored.vc)


@router.get("/credentials/{credential_id}", response_model=CredentialRecordResponse)
async def get_public_credential(
    credential_id: UUID,
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CredentialRecordResponse:
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    stored = await get_credential_db(db_url, credential_id)
    if stored is None:
        raise AppError(status_code=404, code="not_found", message="Credential not found")
    return CredentialRecordResponse(id=stored.id, status=stored.status, vc=stored.vc)


@router.post("/credentials/{credential_id}/revoke", response_model=CredentialRecordResponse)
async def revoke_credential(
    credential_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> CredentialRecordResponse:
    db_url = resolve_database_url(settings.database_url)
    if not db_url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    existing = await get_credential_db(db_url, credential_id)
    if existing is None:
        raise AppError(status_code=404, code="not_found", message="Credential not found")
    if user.is_anonymous and existing.subject_user_id != user.user_id:
        raise AppError(
            status_code=403,
            code="forbidden",
            message="Demo users can only revoke their own credentials",
        )
    ctx = await load_issuance_context_db(
        db_url, user_id=existing.subject_user_id, skill_version_id=existing.skill_version_id
    )
    if ctx is not None:
        require_role(user, ctx.org_id, {"supervisor", "owner"})
    revoked = await revoke_credential_db(db_url, credential_id)
    if revoked is None:
        raise AppError(status_code=404, code="not_found", message="Credential not found")
    return CredentialRecordResponse(id=revoked.id, status=revoked.status, vc=revoked.vc)
