.PHONY: setup contracts db-reset dev check test-e2e eval usage deploy-api lint-py lint-ts

API_DIR := services/api
PY := uv run --project $(API_DIR) python

setup:
	pnpm install
	cd $(API_DIR) && uv sync
	@echo "Playwright browsers install in T-012 once the web app exists."

contracts:
	@bash scripts/gen_contracts.sh

db-reset:
	@bash db/reset.sh

dev:
	@trap 'kill 0' EXIT; \
	(cd $(API_DIR) && uv run uvicorn parampara.api.main:app --host 127.0.0.1 --port 8000 --reload) & \
	(cd $(API_DIR) && uv run python -m parampara.worker) & \
	(pnpm --filter @parampara/web dev) & \
	wait

lint-py:
	cd $(API_DIR) && uv run ruff check . && uv run ruff format --check . && uv run mypy

lint-ts:
	pnpm lint && pnpm typecheck

check: lint-py lint-ts
	cd $(API_DIR) && uv run pytest -q
	pnpm test
	@bash scripts/gen_contracts.sh --check
	$(PY) scripts/size_check.py
	$(PY) scripts/banned_terms.py
	gitleaks detect --no-banner --redact --source . --no-git=false

test-e2e:
	pnpm --filter @parampara/web exec playwright test

eval:
	$(PY) evals/harness/run_eval.py

usage:
	$(PY) evals/harness/usage_report.py

deploy-api:
	docker build -f services/api/Dockerfile -t parampara-api:local .
	@echo "Image built. Render deploys from render.yaml on push to main (see docs/DEPLOY.md)."
	@if [ -n "$$RENDER_DEPLOY_HOOK_URL" ]; then curl -fsS -X POST "$$RENDER_DEPLOY_HOOK_URL" && echo " deploy triggered"; fi
