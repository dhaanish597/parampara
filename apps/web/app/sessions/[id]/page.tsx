"use client";

/**
 * Session summary and replay markers page `/sessions/[id]` (BUILD_PLAN 25.2, T-037).
 */
import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { SessionSummary, StepEvent, StepOutcome } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getSession, issueCredential } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

function formatSec(tMs: number): string {
  return `${(tMs / 1000).toFixed(1)}s`;
}

function assuranceClass(a: StepOutcome["assurance"]): string {
  if (a === "two_key") return "bg-ok-soft text-ok";
  if (a === "single" || a === "manual") return "bg-warn-soft text-warn";
  return "bg-danger-soft text-danger";
}

function StepOutcomesList({ summary }: { summary: SessionSummary }) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{t("session.stepsHeading")}</h2>
      {summary.steps.map((st) => {
        const label =
          st.assurance === "two_key"
            ? t("session.assurance.two_key")
            : st.assurance === "single"
              ? t("session.assurance.single")
              : st.assurance === "manual"
                ? t("session.assurance.manual")
                : t("session.assurance.none");
        return (
          <div key={st.step_id} className="rounded-xl border border-line bg-surface p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium">{st.step_id}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${assuranceClass(st.assurance)}`}>
                {label}
              </span>
            </div>
            {st.errors.length > 0 ? (
              <ul className="mt-1 list-disc pl-4 text-xs text-danger">
                {st.errors.map((err, i) => (
                  <li key={`${st.step_id}-${i}`}>
                    {formatSec(err.t_ms)} · {err.severity} {err.error_id ? `(${err.error_id})` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function MasteryBars({ mastery }: { mastery: SessionSummary["mastery"] }) {
  const { t } = useT();
  if (mastery.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{t("session.masteryHeading")}</h2>
      {mastery.map((item) => {
        const pct = Math.round(item.p_learned * 100);
        return (
          <div key={item.step_id} className="flex items-center gap-3 text-xs">
            <span className="w-10 font-mono">{item.step_id}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-soft">
              <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
            <span className="w-10 text-right font-mono">{pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

function EventMarkers({ events }: { events: readonly StepEvent[] }) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{t("session.timelineHeading")}</h2>
      {events.length === 0 ? (
        <p className="text-sm text-ink-soft">{t("session.noEvents")}</p>
      ) : (
        <ol className="flex flex-col gap-1.5 text-xs">
          {events.map((ev, idx) => (
            <li key={`${ev.t_ms}-${idx}`} className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-1.5">
              <span className="font-mono text-ink-soft">{formatSec(ev.t_ms)}</span>
              <span className="font-medium">{ev.step_id ?? "session"}</span>
              <span className="rounded bg-surface-soft px-2 py-0.5">{ev.type}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function SessionSummaryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const { api, activeRole } = useAuth();
  const [certifying, setCertifying] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  const load = useCallback(() => getSession(api, id), [api, id]);
  const { state, reload } = useApiQuery(load, id.length > 0);

  if (state.kind === "loading") return <LoadingState label="session.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="error.notFound" />;

  const detail = state.data;
  const summary = detail.summary;
  const canCertify =
    Boolean(summary?.credential_eligible) &&
    (activeRole === "supervisor" || activeRole === "owner");

  async function handleCertify(): Promise<void> {
    setCertifying(true);
    setCertError(null);
    try {
      const cred = await issueCredential(api, {
        user_id: detail.trainee_user_id,
        skill_version_id: detail.skill_version_id,
      });
      router.push(`/credentials/${cred.id}`);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : t("error.generic"));
      setCertifying(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold">{t("session.title")}</h1>
        {summary ? (
          <span className={`rounded px-2.5 py-1 text-xs font-semibold ${summary.clean_run ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
            {summary.clean_run ? t("session.cleanRun") : t("session.needsPractice")}
          </span>
        ) : null}
      </header>
      {summary ? (
        <p className="text-sm text-ink-soft">
          {t("session.nextMode", { mode: summary.next_mode })}
        </p>
      ) : null}
      {canCertify ? (
        <div className="flex flex-col gap-2">
          <Button disabled={certifying} onClick={() => void handleCertify()}>
            {certifying ? t("session.certifying") : t("session.certifyButton")}
          </Button>
          {certError ? <p className="text-xs text-danger">{certError}</p> : null}
        </div>
      ) : null}
      {summary ? <StepOutcomesList summary={summary} /> : null}
      {summary ? <MasteryBars mastery={summary.mastery} /> : null}
      <EventMarkers events={detail.events} />
    </section>
  );
}
