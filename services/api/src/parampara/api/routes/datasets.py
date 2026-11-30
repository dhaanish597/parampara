"""Dataset endpoints: POST/GET /v1/datasets and episode preview (BUILD_PLAN 12.2, T-041)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from parampara.api.deps import CurrentUser, get_current_user
from parampara.api.errors import AppError
from parampara.api.settings import Settings, get_settings
from parampara.db.jobs import enqueue_job
from parampara.db.pool import open_db, resolve_database_url
from parampara.db.repos.consents import list_all_consents_db
from parampara.domain.generated import Dataset, EpisodeMeta, Scope
from parampara.tools.scopes import effective_scopes
from parampara.tools.storage import create_signed_download_url

DEMO_EXPORT_PREFIX = "datasets/demo"

router = APIRouter(prefix="/v1")


class BuildDatasetRequest(BaseModel):
    skill_version_id: UUID
    scope: Scope


class BuildDatasetJobResponse(BaseModel):
    job_id: UUID


class DatasetListResponse(BaseModel):
    items: list[Dataset]


class DatasetDetailResponse(BaseModel):
    dataset: Dataset
    episodes: list[EpisodeMeta]
    data_card_md: str


class EpisodePreviewResponse(BaseModel):
    video_url: str | None = None
    keypoints_url: str | None = None
    duration_ms: int | None = None
    is_demo: bool = False
    segments: list[dict[str, Any]]


def _has_any_role(user: CurrentUser, allowed: set[str]) -> bool:
    return any(roles & allowed for roles in user.memberships.values())


def _require_db(settings: Settings) -> str:
    url = resolve_database_url(settings.database_url)
    if not url:
        raise AppError(status_code=503, code="db_unavailable", message="Database is not configured")
    return url


def _row_to_dataset(r: dict[str, Any]) -> Dataset:
    return Dataset(
        id=UUID(str(r["id"])),
        skill_version_id=UUID(str(r["skill_version_id"])),
        scope=Scope(str(r["scope"])),
        name=str(r["name"]),
        episode_count=int(r["episode_count"]),
        hours=float(r["hours"]),
        format="lerobot_v3.0",
        export_path=str(r["export_path"]),
        data_card_md=str(r["data_card_md"]),
        created_at=r["created_at"],
    )


@router.post("/datasets", response_model=BuildDatasetJobResponse)
async def create_dataset_job(
    body: BuildDatasetRequest,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> BuildDatasetJobResponse:
    if not _has_any_role(user, {"owner", "lab_buyer", "supervisor"}):
        raise AppError(status_code=403, code="forbidden", message="Not allowed to build datasets")
    db_url = _require_db(settings)
    job_id = await enqueue_job(
        db_url,
        kind="build_dataset",
        payload={"skill_version_id": str(body.skill_version_id), "scope": body.scope.value},
    )
    return BuildDatasetJobResponse(job_id=job_id)


@router.get("/datasets", response_model=DatasetListResponse)
async def list_datasets(
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> DatasetListResponse:
    if not _has_any_role(user, {"lab_buyer", "owner", "supervisor"}):
        raise AppError(status_code=403, code="forbidden", message="Not allowed to view datasets")
    db_url = _require_db(settings)
    async with open_db(db_url) as conn:
        rows = await (
            await conn.execute(
                "SELECT * FROM datasets WHERE episode_count > 0 ORDER BY created_at DESC"
            )
        ).fetchall()
    return DatasetListResponse(items=[_row_to_dataset(dict(r)) for r in rows])


@router.get("/datasets/{dataset_id}", response_model=DatasetDetailResponse)
async def get_dataset_detail(
    dataset_id: UUID,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> DatasetDetailResponse:
    if not _has_any_role(user, {"lab_buyer", "owner", "supervisor"}):
        raise AppError(status_code=403, code="forbidden", message="Not allowed to view datasets")
    db_url = _require_db(settings)
    async with open_db(db_url) as conn:
        row = await (
            await conn.execute("SELECT * FROM datasets WHERE id = %s", (dataset_id,))
        ).fetchone()
        if row is None:
            raise AppError(status_code=404, code="not_found", message="Dataset not found")
        ep_rows = await (
            await conn.execute(
                "SELECT meta FROM dataset_episodes WHERE dataset_id = %s "
                "ORDER BY episode_index ASC",
                (dataset_id,),
            )
        ).fetchall()
    ds = _row_to_dataset(dict(row))
    episodes = [EpisodeMeta.model_validate(r["meta"]) for r in ep_rows]
    return DatasetDetailResponse(dataset=ds, episodes=episodes, data_card_md=ds.data_card_md)


async def _load_episode(
    db_url: str, dataset_id: UUID, episode_index: int
) -> tuple[dict[str, Any], list[Any], dict[str, Any] | None]:
    async with open_db(db_url) as conn:
        row = await (
            await conn.execute(
                "SELECT e.session_id, e.contributor_user_id, e.meta, d.export_path, d.scope "
                "FROM dataset_episodes e "
                "JOIN datasets d ON d.id = e.dataset_id "
                "WHERE e.dataset_id = %s AND e.episode_index = %s",
                (dataset_id, episode_index),
            )
        ).fetchone()
        if row is None:
            raise AppError(status_code=404, code="not_found", message="Episode not found")
        ev_rows = await (
            await conn.execute(
                "SELECT step_id, type, t_ms FROM step_events WHERE session_id = %s "
                "ORDER BY t_ms ASC",
                (row["session_id"],),
            )
        ).fetchall()
        clip = await (
            await conn.execute(
                "SELECT c.id, c.storage_path, c.finalized_at FROM sessions s "
                "JOIN clips c ON c.id = s.clip_id WHERE s.id = %s",
                (row["session_id"],),
            )
        ).fetchone()
    return dict(row), list(ev_rows), dict(clip) if clip else None


async def _consent_covers_dataset(db_url: str, row: dict[str, Any], clip: dict[str, Any]) -> bool:
    """True while the contributor's effective consent still includes the dataset scope."""
    records = await list_all_consents_db(db_url)
    active = effective_scopes(
        records,
        clip_id=UUID(str(clip["id"])),
        session_id=None,
        owner_user_id=UUID(str(row["contributor_user_id"])),
    )
    return Scope(str(row["scope"])) in active


async def _signed_episode_video(
    settings: Settings, db_url: str, row: dict[str, Any], clip: dict[str, Any] | None
) -> str | None:
    """Signed read URL for a finalized, still-consented clip; None otherwise."""
    if not clip or clip["finalized_at"] is None:
        return None
    if not await _consent_covers_dataset(db_url, row, clip):
        return None
    return await create_signed_download_url(
        supabase_url=settings.supabase_url,
        service_key=settings.supabase_service_role_key,
        bucket="clips",
        path=str(clip["storage_path"]),
    )


@router.get(
    "/datasets/{dataset_id}/episodes/{episode_index}/preview", response_model=EpisodePreviewResponse
)
async def get_episode_preview(
    dataset_id: UUID,
    episode_index: int,
    user: CurrentUser = Depends(get_current_user),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> EpisodePreviewResponse:
    if not _has_any_role(user, {"lab_buyer", "owner", "supervisor"}):
        raise AppError(status_code=403, code="forbidden", message="Not allowed to view episodes")
    db_url = _require_db(settings)
    row, ev_rows, clip = await _load_episode(db_url, dataset_id, episode_index)
    meta = EpisodeMeta.model_validate(row["meta"])
    return EpisodePreviewResponse(
        video_url=await _signed_episode_video(settings, db_url, row, clip),
        keypoints_url=None,  # no export step writes keypoint tracks yet
        duration_ms=meta.duration_ms,
        is_demo=str(row["export_path"]).startswith(DEMO_EXPORT_PREFIX),
        segments=[dict(r) for r in ev_rows],
    )
