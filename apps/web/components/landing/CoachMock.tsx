"use client";

import { useT } from "@/lib/i18n/I18nProvider";

import { Icon } from "../ui/Icon";

const RAIL_STATES = ["done", "done", "current", "pending", "pending"] as const;
const RAIL_STYLE = {
  done: "bg-ok",
  current: "bg-saffron ring-4 ring-saffron/30",
  pending: "bg-white/25",
} as const;

/** Decorative preview of the coach screen: the "Ruko!" moment that defines the product. */
export function CoachMock() {
  const { t } = useT();
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-sm select-none">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border-[6px] border-ink bg-accent-strong shadow-lift">
        <div className="bg-lattice-light absolute inset-0" />
        <div className="absolute inset-x-0 top-0 z-10 flex flex-col items-center gap-1 bg-danger px-4 py-4 text-center text-white">
          <p className="text-3xl font-bold">{t("coach.rukoTitle")}</p>
          <p className="text-sm font-medium opacity-95">{t("landing.mockHazard")}</p>
        </div>
        <div className="absolute inset-x-6 top-1/2 flex -translate-y-1/2 items-center justify-center">
          <span className="flex size-28 items-center justify-center rounded-full border-2 border-dashed border-white/60 bg-white/10 text-white">
            <Icon name="hand" size={44} />
          </span>
        </div>
        <div className="absolute inset-x-4 bottom-4 flex flex-col gap-3 rounded-2xl bg-white/15 p-4 text-white backdrop-blur-md">
          <div className="flex items-center gap-2">
            {RAIL_STATES.map((s, i) => (
              <span key={i} className={`h-2 flex-1 rounded-full ${RAIL_STYLE[s]}`} />
            ))}
          </div>
          <p className="text-base font-medium leading-snug">{t("landing.mockCaption")}</p>
        </div>
      </div>
    </div>
  );
}
