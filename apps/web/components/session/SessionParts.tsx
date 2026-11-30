"use client";

import type { SessionSummary, StepEvent, StepOutcome } from "@parampara/contracts";

import { useT } from "@/lib/i18n/I18nProvider";

import { Badge } from "../ui/Badge";
import type { BadgeTone } from "../ui/Badge";
import { Card, CardTitle } from "../ui/Card";
import { Icon } from "../ui/Icon";

export function formatSec(tMs: number): string {
  return `${(tMs / 1000).toFixed(1)}s`;
}

const ASSURANCE_TONE: Record<StepOutcome["assurance"], BadgeTone> = {
  two_key: "ok",
  single: "warn",
  manual: "warn",
  none: "danger",
};

export function StepOutcomesList({ summary }: { summary: SessionSummary }) {
  const { t } = useT();
  return (
    <Card>
      <CardTitle icon="check">{t("session.stepsHeading")}</CardTitle>
      <ol className="flex flex-col gap-3">
        {summary.steps.map((st) => (
          <li key={st.step_id} className="rounded-xl border border-line bg-bg p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold">{st.step_id}</span>
              <Badge tone={ASSURANCE_TONE[st.assurance]} icon={st.assurance === "two_key" ? "verify" : undefined}>
                {t(`session.assurance.${st.assurance}`)}
              </Badge>
            </div>
            {st.errors.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1 text-sm text-danger">
                {st.errors.map((err, i) => (
                  <li key={`${st.step_id}-${i}`} className="flex items-center gap-2">
                    <Icon name="alert" size={14} />
                    {formatSec(err.t_ms)} · {err.severity} {err.error_id ? `(${err.error_id})` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function MasteryBars({ mastery }: { mastery: SessionSummary["mastery"] }) {
  const { t } = useT();
  if (mastery.length === 0) return null;
  return (
    <Card>
      <CardTitle icon="activity">{t("session.masteryHeading")}</CardTitle>
      <div className="flex flex-col gap-3">
        {mastery.map((item) => {
          const pct = Math.round(item.p_learned * 100);
          return (
            <div key={item.step_id} className="flex items-center gap-3 text-sm">
              <span className="w-10 font-mono text-ink-soft">{item.step_id}</span>
              <div
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={item.step_id}
                className="h-3 flex-1 overflow-hidden rounded-full bg-surface-soft"
              >
                <div className={`h-full rounded-full ${pct >= 80 ? "bg-ok" : "bg-accent"}`} style={{ width: `${pct}%` }} />
              </div>
              <span className="w-12 text-right font-mono font-semibold">{pct}%</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function EventMarkers({ events }: { events: readonly StepEvent[] }) {
  const { t } = useT();
  return (
    <Card>
      <CardTitle icon="clock">{t("session.timelineHeading")}</CardTitle>
      {events.length === 0 ? (
        <p className="text-ink-soft">{t("session.noEvents")}</p>
      ) : (
        <ol className="relative flex flex-col gap-3 border-l-2 border-line pl-5">
          {events.map((ev, idx) => (
            <li key={`${ev.t_ms}-${idx}`} className="relative flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span aria-hidden="true" className="absolute -left-[1.6875rem] top-1.5 size-3 rounded-full border-2 border-surface bg-accent ring-1 ring-accent" />
              <span className="font-mono font-semibold">{formatSec(ev.t_ms)}</span>
              <span className="font-medium text-ink-soft">{ev.step_id ?? "session"}</span>
              <span className="rounded-full bg-surface-soft px-2.5 py-0.5 text-xs font-semibold">{ev.type}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
