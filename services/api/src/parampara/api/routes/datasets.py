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
from parampara.domain.generated import Dataset, EpisodeMeta, Scope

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
    video_url: str
    keypoints_url: str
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
    async with open_db(db_url) as conn:
        row = await (
            await conn.execute(
                "SELECT session_id, meta FROM dataset_episodes "
                "WHERE dataset_id = %s AND episode_index = %s",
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
    base = settings.public_web_origin.rstrip("/")
    return EpisodePreviewResponse(
        video_url=f"{base}/api/datasets/{dataset_id}/episodes/{episode_index}/video",
        keypoints_url=f"{base}/api/datasets/{dataset_id}/episodes/{episode_index}/keypoints",
        segments=[dict(r) for r in ev_rows],
    )
