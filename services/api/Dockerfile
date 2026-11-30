# Parampara API + background worker in one container (BUILD_PLAN 30.2, CR-001).
# Build context is the repository root:
#   docker build -f services/api/Dockerfile -t parampara-api .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:/usr/local/bin:$PATH"

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && apt-get clean

COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv

WORKDIR /app/services/api

# Dependencies first for layer caching.
COPY services/api/pyproject.toml services/api/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Source stays on disk (not installed) because the API reads contracts/fixtures
# relative to the repository root (/app/contracts).
COPY services/api/src ./src
COPY contracts /app/contracts
COPY services/api/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENV PYTHONPATH=/app/services/api/src
EXPOSE 8000
CMD ["/app/entrypoint.sh"]
