"""FastAPI application entrypoint (BUILD_PLAN 12.1)."""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from parampara.api.errors import register_error_handlers
from parampara.api.routes import (
    auth,
    clips,
    compiler,
    consents,
    credentials,
    dashboard,
    datasets,
    health,
    interviewer,
    licences,
    live_token,
    sessions,
    skill_versions,
    traces,
    verify,
)
from parampara.api.settings import get_settings
from parampara.db.pool import close_pool, init_pool
from parampara.telemetry.recorder import get_telemetry_bus


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    await init_pool(settings.database_url)
    get_telemetry_bus().configure(
        database_url=settings.database_url,
        langfuse_public_key=settings.langfuse_public_key,
        langfuse_secret_key=settings.langfuse_secret_key,
        langfuse_host=settings.langfuse_host,
    )
    try:
        yield
    finally:
        await get_telemetry_bus().flush()
        await close_pool()


_LOCAL_DEV_ORIGINS = (
    "http://localhost:3000",
    "https://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
)


def _cors_origins(public_web_origin: str, app_env: str) -> list[str]:
    extra = _LOCAL_DEV_ORIGINS if app_env == "local" else ()
    return [public_web_origin, *(o for o in extra if o != public_web_origin)]


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Parampara API", version=settings.app_version, lifespan=_lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins(settings.public_web_origin, settings.app_env),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def attach_request_id(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        req_id = request.headers.get("X-Request-Id") or str(uuid4())
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers["X-Request-Id"] = req_id
        return response

    register_error_handlers(app)
    _include_routers(app)
    return app


def _include_routers(app: FastAPI) -> None:
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(clips.router)
    app.include_router(compiler.router)
    app.include_router(skill_versions.router)
    app.include_router(interviewer.router)
    app.include_router(traces.router)
    app.include_router(consents.router)
    app.include_router(credentials.router)
    app.include_router(datasets.router)
    app.include_router(dashboard.router)
    app.include_router(licences.router)
    app.include_router(sessions.router)
    app.include_router(live_token.router)
    app.include_router(verify.router)


app = create_app()
