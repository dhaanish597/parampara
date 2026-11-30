"use client";

/** Step, error and correction marks over the episode duration. */
import type { EpisodeBands } from "@/lib/edge/episodeBands";
import { useT } from "@/lib/i18n/I18nProvider";

function pct(ms: number, total: number): string {
  return `${Math.min(100, Math.max(0, (ms / total) * 100))}%`;
}

export function EpisodeTimeline({ bands, durationMs }: { bands: EpisodeBands; durationMs: number }) {
  const { t } = useT();
  return (
    <>
    <div className="relative h-7 rounded-lg bg-surface-soft" aria-label={t("dataset.timeline")}>
      {bands.steps.map((s) => (
        <span key={s.stepId} title={s.stepId} className="absolute top-0 h-2 rounded bg-accent/70"
          style={{ left: pct(s.startMs, durationMs), width: pct(Math.max(s.endMs - s.startMs, 200), durationMs) }} />
      ))}
      {bands.errors.map((ms, i) => (
        <span key={`e${ms}-${i}`} title={t("dataset.legendError")} className="absolute bottom-0 h-3 w-1 bg-danger" style={{ left: pct(ms, durationMs) }} />
      ))}
      {bands.corrections.map((ms, i) => (
        <span key={`c${ms}-${i}`} title={t("dataset.legendCorrection")} className="absolute bottom-0 h-3 w-1 bg-ok" style={{ left: pct(ms, durationMs) }} />
      ))}
    </div>
    <p className="flex flex-wrap gap-4 text-sm font-medium text-ink-soft">
      <span>{t("dataset.legendStep")}</span><span className="text-danger">{t("dataset.legendError")}</span><span className="text-ok">{t("dataset.legendCorrection")}</span>
    </p>
    </>
  );
}
