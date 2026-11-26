"use client";

/**
 * Full-width pre-error interrupt overlay (BUILD_PLAN 17.5 & 25.3, T-014).
 * Covers the top third in red for 2 seconds when a hazard rule fires.
 */
import type { LocalizedText } from "@parampara/contracts";

import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

export interface RukoBannerProps {
  readonly text: LocalizedText | null;
}

export function RukoBanner({ text }: RukoBannerProps) {
  const { t, locale } = useT();
  if (!text) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-x-0 top-0 z-50 flex min-h-[28vh] flex-col items-center justify-center gap-2 bg-danger px-6 py-6 text-center text-white shadow-lg"
    >
      <p className="text-3xl font-bold tracking-wide">{t("coach.rukoTitle")}</p>
      <p className="max-w-md text-lg font-medium">{pickText(text, locale)}</p>
    </div>
  );
}
