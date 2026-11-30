# evals

| Path | Contents |
| --- | --- |
| `harness/run_eval.py` | Scores labelled runs and writes `EVAL_REPORT.md` |
| `harness/usage_report.py` | Writes `docs/USAGE.md` from the `model_calls` table |
| `labels/` | Human labels, one JSON file per run (empty) |
| `runs/` | Local run data, ignored by git |

```bash
make eval     # writes evals/EVAL_REPORT.md
make usage    # writes docs/USAGE.md; needs DATABASE_URL to read real calls
```

## Current state

`EVAL_REPORT.md` comes from a two-run **synthetic smoke fixture** built into `run_eval.py`. Its numbers exercise the harness and say nothing about accuracy on real video; the verifier p50 and p95 values on two samples are not meaningful.

The harness does not yet load observed results for labelled runs: with files in `labels/`, every observation is empty. Wire that in before reporting real metrics.
