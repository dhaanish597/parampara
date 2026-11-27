"""Generate docs/USAGE.md from real Postgres `model_calls` rows (BUILD_PLAN 13.3, T-047)."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

import psycopg

from parampara.api.settings import get_settings

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_PATH = REPO_ROOT / "docs" / "USAGE.md"


def main() -> int:
    settings = get_settings()
    rows: list[tuple[object, ...]] = []
    if settings.database_url:
        with psycopg.connect(settings.database_url, connect_timeout=3) as conn:
            rows = conn.execute(
                "SELECT agent, model, count(*)::int, coalesce(sum(input_tokens), 0)::int, "
                "coalesce(sum(output_tokens), 0)::int, "
                "coalesce(percentile_cont(0.5) within group (order by latency_ms), 0)::int, "
                "coalesce(percentile_cont(0.95) within group (order by latency_ms), 0)::int, "
                "coalesce(sum(cost_usd), 0)::float "
                "FROM model_calls GROUP BY agent, model ORDER BY count(*) DESC"
            ).fetchall()
    now = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    lines = [
        "# Parampara Model Usage Report",
        "",
        f"**Generated:** {now}  ",
        "**Source:** `model_calls` table (PostgreSQL)",
        "",
        "| Agent | Model | Calls | Input Tokens | Output Tokens | p50 (ms) | p95 (ms) | Cost (USD) |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    if not rows:
        lines.append("| _(none yet)_ | - | 0 | 0 | 0 | 0 | 0 | $0.000000 |")
    else:
        for r in rows:
            lines.append(
                f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} | {r[4]} | {r[5]} | {r[6]} | ${float(r[7]):.6f} |"
            )
    lines.append("")
    OUT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({len(rows)} agent/model groups)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
