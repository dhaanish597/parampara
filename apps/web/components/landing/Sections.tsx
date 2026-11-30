"use client";

import { useT } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/translate";

import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Icon } from "../ui/Icon";
import type { IconName } from "../ui/Icon";

const PILLARS: ReadonlyArray<{ key: "coach" | "credential" | "data"; icon: IconName }> = [
  { key: "coach", icon: "coach" },
  { key: "credential", icon: "verify" },
  { key: "data", icon: "rupee" },
];

const STEPS = [1, 2, 3, 4] as const;

const IMPACT: ReadonlyArray<{ value: string; label: MessageKey }> = [
  { value: "3×", label: "landing.impact.1" },
  { value: "100%", label: "landing.impact.2" },
  { value: "0", label: "landing.impact.3" },
];

export function Pillars() {
  const { t } = useT();
  return (
    <section aria-labelledby="pillars-title" className="flex flex-col gap-6">
      <h2 id="pillars-title" className="text-h1">{t("landing.pillarsTitle")}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {PILLARS.map(({ key, icon }) => (
          <Card key={key} interactive className="flex flex-col gap-3">
            <span className={`flex size-12 items-center justify-center rounded-2xl shadow-crisp ${key === "data" ? "bg-saffron text-ink" : "bg-accent text-white"}`}>
              <Icon name={icon} size={24} />
            </span>
            <h3 className="text-h2">{t(`landing.pillar.${key}.title`)}</h3>
            <p className="text-ink-soft">{t(`landing.pillar.${key}.text`)}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}

export function HowItWorks() {
  const { t } = useT();
  return (
    <section aria-labelledby="how-title" className="flex flex-col gap-6">
      <h2 id="how-title" className="text-h1">{t("landing.howTitle")}</h2>
      <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((n) => (
          <li key={n} className="relative flex gap-4 rounded-[1.25rem] border border-line bg-surface p-5 shadow-card lg:flex-col">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg font-bold text-accent-strong">{n}</span>
            <div>
              <h3 className="text-h3">{t(`landing.how.${n}.title`)}</h3>
              <p className="mt-1 text-ink-soft">{t(`landing.how.${n}.text`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ImpactStrip() {
  const { t } = useT();
  return (
    <section aria-labelledby="impact-title" className="bg-lattice-light relative overflow-hidden rounded-[1.75rem] bg-accent-strong p-6 text-white sm:p-10">
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <h2 id="impact-title" className="text-h1">{t("landing.impactTitle")}</h2>
        <Badge tone="saffron" size="md" icon="alert">{t("landing.impactNote")}</Badge>
      </div>
      <dl className="relative mt-8 grid gap-6 sm:grid-cols-3">
        {IMPACT.map(({ value, label }) => (
          <div key={label} className="flex flex-col gap-1 border-l-2 border-saffron pl-4">
            <dd className="order-1 text-5xl font-bold tracking-tight tabular-nums">{value}</dd>
            <dt className="text-white/85">{t(label)}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
