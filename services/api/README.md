# services/api

FastAPI service and background job worker (Python 3.12, uv). Setup is in the [root README](../../README.md); deployment in [docs/DEPLOY.md](../../docs/DEPLOY.md).

## Layout (`src/parampara`)

| Path | Contents |
| --- | --- |
| `api/` | Routes under `/v1`, auth, errors, `settings.py` (all backend model ids) |
| `agents/` | `llm.py` gateway, compiler, verifier, coach and interviewer config, refinery, prompts |
| `tools/` | Deterministic code: credentials, Merkle, consent ledger, scopes, royalties, mastery |
| `db/` | Plain SQL repositories and the job queue |
| `worker.py`, `worker_jobs/` | `finalize_clip`, `compile_skill`, `tts_hazards`, `build_dataset` |
| `telemetry/` | Model-call and trace recording, optional Langfuse |

## Commands

```bash
cd services/api
cp .env.example .env                      # fill in values; never commit
uv sync
uv run uvicorn parampara.api.main:app --reload --port 8000
uv run python -m parampara.worker         # second terminal
uv run pytest -q                          # database and live tests skip when not configured
uv run ruff check . && uv run mypy
```

Health check: `GET /v1/health`. Interactive API docs: `/docs`.

The Docker image (build from the repository root with `make deploy-api`) runs the API and worker together via `entrypoint.sh`.
