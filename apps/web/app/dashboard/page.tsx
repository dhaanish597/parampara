"use client";

/**
 * Factory Command Centre `/dashboard` (BUILD_PLAN 24 & 25.2, T-045).
 * Displays learning status, time to competency, step hotspots, credentials,
 * data earnings, and agent activity. Never scores or ranks individual workers.
 */
import Link from "next/link";
import { useCallback } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getOrgDashboard } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { primaryOrgId } from "@/lib/auth/roles";
import { useT } from "@/lib/i18n/I18nProvider";

function statusTone(status: string): string {
  if (status === "certified") return "bg-ok-soft text-ok";
  if (status === "exam_ready") return "bg-accent/15 text-accent";
  if (status === "learning") return "bg-warn-soft text-warn";
  return "bg-surface-soft text-ink-soft";
}

export default function DashboardPage() {
  const { t } = useT();
  const { api, me } = useAuth();
  const orgId = primaryOrgId(me);
  const load = useCallback(() => getOrgDashboard(api, orgId ?? ""), [api, orgId]);
  const { state, reload } = useApiQuery(load, orgId !== null);

  if (orgId === null) return <EmptyState label="skills.noOrg" />;
  if (state.kind === "loading") return <LoadingState label="skills.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="dashboard.noData" />;

  const d = state.data;

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-h1 font-semibold">{t("dashboard.title")}</h1>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">{t("dashboard.dataEarnings")}</h2>
          <p className="mt-1 text-lg font-bold">
            ₹{(d.data_earnings.worker_paise / 100).toFixed(2)} · {d.data_earnings.licences_count} licences
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">{t("dashboard.agentActivity")}</h2>
          <p className="mt-1 text-lg font-bold">
            {d.agent_activity.calls} calls · ${d.agent_activity.cost_usd.toFixed(4)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <h2 className="mb-2 font-semibold">{t("dashboard.skillMatrix")}</h2>
        {d.skill_matrix.length === 0 ? (
          <p className="text-ink-soft">{t("dashboard.noData")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {d.skill_matrix.map((row) => (
              <li key={`${row.user_id}-${row.skill_version_id}`} className="flex items-center justify-between">
                <span>{row.display_name}</span>
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${statusTone(row.status)}`}>
                  {row.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <h2 className="mb-2 font-semibold">{t("dashboard.hotspots")}</h2>
        {d.step_hotspots.length === 0 ? (
          <p className="text-ink-soft">{t("dashboard.noData")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {d.step_hotspots.map((h) => {
              const pct = Math.round(h.error_rate * 100);
              return (
                <li key={`${h.skill_version_id}-${h.step_id}`} className="flex items-center gap-3 text-xs">
                  <span className="w-10 font-mono">{h.step_id}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-soft">
                    <div className="h-full bg-danger" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-20 text-right font-mono">{pct}% ({h.error_events})</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 font-semibold">{t("dashboard.ttc")}</h2>
          {d.time_to_competency.length === 0 ? (
            <p className="text-ink-soft">{t("dashboard.noData")}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs">
              {d.time_to_competency.map((row) => (
                <li key={`${row.user_id}-${row.certified_at}`}>
                  {row.sessions_count} sessions · {row.hours.toFixed(1)}h
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 font-semibold">{t("dashboard.credentials")}</h2>
          {d.credentials.length === 0 ? (
            <p className="text-ink-soft">{t("dashboard.noData")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-xs">
              {d.credentials.map((c) => (
                <li key={c.id} className="flex items-center justify-between">
                  <span>{c.display_name}</span>
                  <Link href={`/verify/${c.id}`} className="text-accent underline">
                    {c.status}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
