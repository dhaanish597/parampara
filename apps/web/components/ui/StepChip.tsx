"use client";

/**
 * Exemplar component (BUILD_PLAN 31.4): typed props from contracts, Tailwind tokens only,
 * every string through useT(), accessible name and state, 48 px touch target.
 */
import type { LocalizedText } from "@parampara/contracts";

import { pickText } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/I18nProvider";

export type StepChipState = "pending" | "current" | "done" | "failed";

export interface StepChipProps {
  order: number;
  title: LocalizedText;
  state: StepChipState;
  critical?: boolean;
}

const STATE_CLASSES: Record<StepChipState, string> = {
  pending: "border-line bg-surface text-ink-soft",
  current: "border-accent bg-accent-soft text-accent-strong ring-2 ring-accent/70",
  done: "border-ok/50 bg-ok-soft text-ok",
  failed: "border-danger/50 bg-danger-soft text-danger",
};

const STATE_ICONS: Record<StepChipState, string> = {
  pending: "○",
  current: "●",
  done: "✓",
  failed: "!",
};

export function StepChip({ order, title, state, critical = false }: StepChipProps) {
  const { t, locale } = useT();
  return (
    <li
      className={`flex min-h-touch items-center gap-2.5 rounded-xl border px-3 py-2 text-[0.9375rem] transition-colors ${STATE_CLASSES[state]}`}
      aria-current={state === "current" ? "step" : undefined}
    >
      <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/70 text-sm font-bold">
        {STATE_ICONS[state]}
      </span>
      <span className="font-semibold tabular-nums">{order}</span>
      <span className="min-w-0 break-words">{pickText(title, locale)}</span>
      <span className="sr-only">{t(`step.state.${state}`)}</span>
      {critical ? (
        <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-saffron-soft px-2 py-0.5 text-xs font-semibold text-saffron-strong">
          {t("step.critical")}
        </span>
      ) : null}
    </li>
  );
}
