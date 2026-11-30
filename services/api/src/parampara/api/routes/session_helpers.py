"""Helpers for session start: master lookup and the signed clip upload (BUILD_PLAN 12.2)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from parampara.api.settings import Settings
from parampara.db.pool import open_db, resolve_database_url
from parampara.db.repos.clips import build_clip_storage_path
from parampara.db.repos.sessions_db import SESSION_CLIP_MIME
from parampara.db.repos.skill_versions import SkillVersionRow
from parampara.domain.generated import Upload
from parampara.tools.storage import create_signed_upload_url

UPLOAD_TTL = timedelta(minutes=10)


async def load_master_name(database_url: str, sv: SkillVersionRow) -> str:
    url = resolve_database_url(database_url)
    if not url:
        return "Master"
    sql = (
        "SELECT p.display_name FROM skill_versions sv "
        "JOIN profiles p ON p.id = sv.author_user_id WHERE sv.id = %s"
    )
    async with open_db(url) as conn:
        row = await (await conn.execute(sql, (sv.id,))).fetchone()
    return str(row["display_name"]) if row else "Master"


async def build_session_upload(settings: Settings, org_id: UUID, clip_id: UUID) -> Upload:
    """Supabase Storage signed upload URL; local-upload stub only when Storage is not configured."""
    signed = await create_signed_upload_url(
        supabase_url=settings.supabase_url,
        service_key=settings.supabase_service_role_key,
        bucket="clips",
        path=build_clip_storage_path(org_id, clip_id, SESSION_CLIP_MIME),
    )
    return Upload(
        clip_id=clip_id,
        signed_url=signed or f"{settings.public_web_origin}/api/local-upload/{clip_id}",
        expires_at=datetime.now(UTC) + UPLOAD_TTL,
    )
