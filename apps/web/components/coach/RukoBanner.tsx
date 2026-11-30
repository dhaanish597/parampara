"use client";

/**
 * Full-width pre-error interrupt overlay (BUILD_PLAN 17.5 & 25.3, T-014).
 * Covers the top third in red for 2 seconds when a hazard rule fires.
 * The drop-in and beacon motion are disabled under prefers-reduced-motion.
 */
import type { LocalizedText } from "@parampara/contracts";

import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

import { Icon } from "../ui/Icon";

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
      className="animate-ruko bg-lattice-light fixed inset-x-0 top-0 z-50 flex min-h-[30vh] flex-col items-center justify-center gap-3 border-b-8 border-white/30 bg-danger px-6 py-8 text-center text-white shadow-2xl"
    >
      <span className="animate-beacon flex size-16 items-center justify-center rounded-full bg-white text-danger">
        <Icon name="alert" size={34} strokeWidth={2.4} />
      </span>
      <p className="text-5xl font-extrabold tracking-wide sm:text-7xl">{t("coach.rukoTitle")}</p>
      <p className="max-w-2xl text-xl font-semibold sm:text-2xl">{pickText(text, locale)}</p>
    </div>
  );
}
