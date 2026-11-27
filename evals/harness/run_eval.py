"""Evaluation harness and report generator (BUILD_PLAN 29.2-29.3, T-047)."""

from __future__ import annotations

import json
import statistics
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
LABELS_DIR = REPO_ROOT / "evals" / "labels"
REPORT_PATH = REPO_ROOT / "evals" / "EVAL_REPORT.md"


def _score_one_run(
    lbl: dict[str, Any],
    obs: dict[str, Any],
    by_type_hits: dict[str, int],
    by_type_total: dict[str, int],
    latencies: list[int],
) -> tuple[bool, int, int, int]:
    risks = obs.get("risk_events", [])
    mistakes = lbl.get("mistakes", [])
    is_clean = len(mistakes) == 0
    fa = len(risks) if is_clean else 0
    for m in mistakes:
        mtype, t_m = str(m["type"]), int(m["t_ms"])
        by_type_total[mtype] = by_type_total.get(mtype, 0) + 1
        matched = [int(r["t_ms"]) - t_m for r in risks if -500 <= int(r["t_ms"]) - t_m <= 5000]
        if matched:
            by_type_hits[mtype] = by_type_hits.get(mtype, 0) + 1
            latencies.append(max(0, min(matched)))
    obs_steps = {str(s["step_id"]): int(s["t_ms"]) for s in obs.get("verified_steps", [])}
    hits = sum(
        1
        for st in lbl.get("steps", [])
        if str(st["step_id"]) in obs_steps
        and abs(obs_steps[str(st["step_id"])] - int(st["end_ms"])) <= 5000
    )
    return is_clean, fa, hits, len(lbl.get("steps", []))


def score_runs(
    labels: list[dict[str, Any]], observed: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    """Compute all BUILD_PLAN 29.3 metrics from labelled and observed runs."""
    by_type_hits = {f"M{i}": 0 for i in range(1, 6)}
    by_type_total = {f"M{i}": 0 for i in range(1, 6)}
    latencies: list[int] = []
    v_latencies: list[int] = []
    clean_runs, false_alarms, step_matches, step_total = 0, 0, 0, 0
    for lbl in labels:
        obs = observed.get(str(lbl["run_id"]), {})
        v_latencies.extend(int(x) for x in obs.get("verifier_latencies_ms", []))
        is_c, fa, sm, st = _score_one_run(lbl, obs, by_type_hits, by_type_total, latencies)
        clean_runs += int(is_c)
        false_alarms += fa
        step_matches += sm
        step_total += st
    recall = {
        k: round(by_type_hits[k] / by_type_total[k], 3) if by_type_total[k] else None
        for k in sorted(by_type_total)
    }
    v_sorted = sorted(v_latencies)
    p50 = int(statistics.median(v_sorted)) if v_sorted else 0
    p95 = v_sorted[int(0.95 * (len(v_sorted) - 1))] if v_sorted else 0
    return {
        "total_runs": len(labels),
        "clean_runs": clean_runs,
        "mistake_recall": recall,
        "false_alarms_per_clean_run": round(false_alarms / clean_runs, 3) if clean_runs else 0.0,
        "median_interrupt_latency_ms": int(statistics.median(latencies)) if latencies else 0,
        "step_verification_agreement": round(step_matches / step_total, 3) if step_total else 0.0,
        "verifier_p50_ms": p50,
        "verifier_p95_ms": p95,
    }


def _synthetic_smoke_dataset() -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    labels = [
        {
            "run_id": "synthetic-clean-01",
            "person": "synthetic",
            "lighting": "synthetic",
            "steps": [{"step_id": "s2", "start_ms": 0, "end_ms": 3000}],
            "mistakes": [],
        },
        {
            "run_id": "synthetic-m1-01",
            "person": "synthetic",
            "lighting": "synthetic",
            "steps": [{"step_id": "s3", "start_ms": 0, "end_ms": 4000}],
            "mistakes": [{"type": "M1", "step_id": "s3", "t_ms": 2000}],
        },
    ]
    observed = {
        "synthetic-clean-01": {
            "risk_events": [],
            "verified_steps": [{"step_id": "s2", "t_ms": 3200}],
            "verifier_latencies_ms": [1100],
        },
        "synthetic-m1-01": {
            "risk_events": [{"t_ms": 2280}],
            "verified_steps": [{"step_id": "s3", "t_ms": 4300}],
            "verifier_latencies_ms": [1450],
        },
    }
    return labels, observed


def render_report(metrics: dict[str, Any], *, is_synthetic: bool) -> str:
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    source_note = (
        "Synthetic smoke fixture (awaiting real T-046 physical bench recordings)"
        if is_synthetic
        else f"{metrics['total_runs']} human-verified runs from `evals/labels/`"
    )
    m1 = metrics["mistake_recall"].get("M1")
    lines = [
        "# Parampara Evaluation Report",
        "",
        f"**Generated:** {now}  ",
        f"**Dataset:** {source_note}",
        "",
        "| Metric | Value | Target (BUILD_PLAN 29.3) |",
        "| --- | --- | --- |",
        f"| M1 recall (phase/neutral swap) | {m1 if m1 is not None else 'n/a'} | >= 0.90 |",
        f"| False alarms per clean run | {metrics['false_alarms_per_clean_run']} | <= 0.30 |",
        f"| Median interrupt latency | {metrics['median_interrupt_latency_ms']} ms | < 600 ms |",
        f"| Step verification agreement | {metrics['step_verification_agreement']} | >= 0.85 |",
        f"| Verifier latency (p50 / p95) | {metrics['verifier_p50_ms']} ms / {metrics['verifier_p95_ms']} ms | p95 < 4000 ms |",
        "",
        "## Limits",
        "- Single skill (`terminal-wiring`), demo lighting. Replace synthetic smoke with 30 physical T-046 runs before final submission.",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    label_files = sorted(LABELS_DIR.glob("*.json")) if LABELS_DIR.exists() else []
    if label_files:
        labels = [json.loads(p.read_text(encoding="utf-8")) for p in label_files]
        observed: dict[str, dict[str, Any]] = {}
        is_synthetic = False
    else:
        labels, observed = _synthetic_smoke_dataset()
        is_synthetic = True
    metrics = score_runs(labels, observed)
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(render_report(metrics, is_synthetic=is_synthetic), encoding="utf-8")
    print(f"Wrote {REPORT_PATH} (runs={metrics['total_runs']}, synthetic={is_synthetic})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
