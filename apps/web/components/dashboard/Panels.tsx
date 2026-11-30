"use client";

import Link from "next/link";

import type { DashboardData } from "@/lib/api/endpoints";
import { useT } from "@/lib/i18n/I18nProvider";

import { Badge } from "../ui/Badge";
import type { BadgeTone } from "../ui/Badge";
import { Card, CardTitle } from "../ui/Card";
import { HoursChart, STATUS_LABEL, STATUS_ORDER, StatusDonut, toStatusKey } from "./charts";
import type { StatusKey } from "./charts";

const TONE: Record<StatusKey, BadgeTone> = { certified: "ok", exam_ready: "accent", learning: "saffron", not_started: "neutral" };

function None() {
  const { t } = useT();
  return <p className="text-ink-soft">{t("dashboard.noData")}</p>;
}

export function SkillMatrixPanel({ rows }: { rows: DashboardData["skill_matrix"] }) {
  const { t } = useT();
  const counts = Object.fromEntries(STATUS_ORDER.map((k) => [k, 0])) as Record<StatusKey, number>;
  rows.forEach((r) => { counts[toStatusKey(r.status)] += 1; });
  return (
    <Card>
      <CardTitle icon="users">{t("dashboard.skillMatrix")}</CardTitle>
      {rows.length === 0 ? <None /> : (
        <div className="grid gap-6 md:grid-cols-2">
          <StatusDonut counts={counts} />
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li key={`${row.user_id}-${row.skill_version_id}`} className="flex items-center justify-between gap-2 rounded-xl bg-bg px-3 py-2">
                <span className="min-w-0 truncate font-medium">{row.display_name}</span>
                <Badge tone={TONE[toStatusKey(row.status)]}>
                  {t(STATUS_LABEL[toStatusKey(row.status)])}
                  <span className="sr-only" aria-hidden="true">{row.status}</span>
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function HotspotsPanel({ rows }: { rows: DashboardData["step_hotspots"] }) {
  const { t } = useT();
  return (
    <Card>
      <CardTitle icon="alert">{t("dashboard.hotspots")}</CardTitle>
      {rows.length === 0 ? <None /> : (
        <ul className="flex flex-col gap-4">
          {rows.map((h) => {
            const pct = Math.round(h.error_rate * 100);
            return (
              <li key={`${h.skill_version_id}-${h.step_id}`} className="flex items-center gap-3 text-sm">
                <span className="w-10 font-mono font-semibold">{h.step_id}</span>
                <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-surface-soft">
                  <div className="h-full rounded-full bg-danger" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-24 text-right font-mono font-semibold">{pct}% ({h.error_events})</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function CompetencyPanel({ rows }: { rows: DashboardData["time_to_competency"] }) {
  const { t } = useT();
  return (
    <Card>
      <CardTitle icon="clock">{t("dashboard.ttc")}</CardTitle>
      {rows.length === 0 ? <None /> : (
        <div className="flex flex-col gap-3">
          <HoursChart hours={rows.map((r) => r.hours)} />
          <ul className="flex flex-col gap-1 text-sm text-ink-soft">
            {rows.map((row) => (
              <li key={`${row.user_id}-${row.certified_at}`}>
                {row.sessions_count} sessions · {Number(row.hours).toFixed(1)}h
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function CredentialsPanel({ rows }: { rows: DashboardData["credentials"] }) {
  const { t } = useT();
  return (
    <Card>
      <CardTitle icon="verify">{t("dashboard.credentials")}</CardTitle>
      {rows.length === 0 ? <None /> : (
        <ul className="flex flex-col gap-2">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-bg px-3 py-2">
              <span className="min-w-0 truncate font-medium">{c.display_name}</span>
              <Link href={`/verify/${c.id}`} className="inline-flex min-h-9 items-center rounded-full bg-ok-soft px-3 text-sm font-semibold text-ok underline-offset-2 hover:underline">
                {c.status}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
