"""Shared pytest fixtures."""

from __future__ import annotations

import pytest


@pytest.fixture
def offline_db(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep an in-memory test off Postgres, even where DATABASE_URL is exported (CI).

    An empty Settings.database_url falls back to $DATABASE_URL (db/pool.py), and the
    ad-hoc users these tests invent have no profiles row.
    """
    monkeypatch.delenv("DATABASE_URL", raising=False)
