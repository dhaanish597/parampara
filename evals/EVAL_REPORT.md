# Parampara Evaluation Report

**Generated:** 2026-11-27 11:57 UTC  
**Dataset:** Synthetic smoke fixture (awaiting real T-046 physical bench recordings)

| Metric | Value | Target (BUILD_PLAN 29.3) |
| --- | --- | --- |
| M1 recall (phase/neutral swap) | 1.0 | >= 0.90 |
| False alarms per clean run | 0.0 | <= 0.30 |
| Median interrupt latency | 280 ms | < 600 ms |
| Step verification agreement | 1.0 | >= 0.85 |
| Verifier latency (p50 / p95) | 1275 ms / 1100 ms | p95 < 4000 ms |

## Limits
- Single skill (`terminal-wiring`), demo lighting. Replace synthetic smoke with 30 physical T-046 runs before final submission.
