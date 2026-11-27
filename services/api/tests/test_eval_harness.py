"""Unit tests for eval harness scoring (BUILD_PLAN 29.3, T-047)."""

from __future__ import annotations

import importlib.util
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]


def _load_eval_mod() -> object:
    spec = importlib.util.spec_from_file_location(
        "run_eval", REPO_ROOT / "evals" / "harness" / "run_eval.py"
    )
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_eval_harness_scores_m1_recall_false_alarms_and_agreement() -> None:
    mod = _load_eval_mod()
    labels, observed = mod._synthetic_smoke_dataset()  # type: ignore[attr-defined]
    m = mod.score_runs(labels, observed)  # type: ignore[attr-defined]
    assert m["mistake_recall"]["M1"] == 1.0
    assert m["false_alarms_per_clean_run"] == 0.0
    assert m["median_interrupt_latency_ms"] == 280
    assert m["step_verification_agreement"] == 1.0
