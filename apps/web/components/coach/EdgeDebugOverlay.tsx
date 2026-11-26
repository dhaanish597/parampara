"use client";

/**
 * Compact edge vision FPS debug overlay (BUILD_PLAN 17.4, T-014 AC1).
 */
import type { EdgeEngineStats } from "@/lib/edge/engine";
import { useT } from "@/lib/i18n/I18nProvider";

export interface EdgeDebugOverlayProps {
  readonly stats: EdgeEngineStats | null;
}

export function EdgeDebugOverlay({ stats }: EdgeDebugOverlayProps) {
  const { t } = useT();
  if (!stats) return null;
  return (
    <div
      aria-label={t("coach.edgeStatsLabel")}
      className="pointer-events-none rounded-lg bg-black/70 px-2.5 py-1 text-xs font-mono text-white"
    >
      {t("coach.edgeFps", { fps: stats.medianFps ?? stats.fps, hands: stats.handsDetected })}
    </div>
  );
}
