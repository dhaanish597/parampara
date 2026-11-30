"use client";

import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";
import type { SkillVersionSummary } from "@/lib/api/types";

import { Badge } from "../ui/Badge";
import type { BadgeTone } from "../ui/Badge";
import { LinkButton } from "../ui/Button";
import { Card } from "../ui/Card";
import { Icon } from "../ui/Icon";
import { StepChip } from "../ui/StepChip";

const STATUS_TONE: Record<SkillVersionSummary["status"], BadgeTone> = {
  approved: "ok",
  in_review: "warn",
  draft: "neutral",
  retired: "neutral",
};

export function SkillCard({ skill }: { skill: SkillVersionSummary }) {
  const { t, locale } = useT();
  const steps = [...skill.graph.steps].sort((a, b) => a.order - b.order);
  return (
    <Card as="article" interactive className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[skill.status]} icon={skill.status === "approved" ? "check" : undefined}>
            {t(`skills.status.${skill.status}`)}
          </Badge>
          <Badge tone="accent">{t("skills.version", { version: skill.version })}</Badge>
          <Badge tone="neutral" icon="skills">{t("skills.steps", { count: steps.length })}</Badge>
        </div>
        <h2 className="text-h1 !text-[1.625rem]">{pickText(skill.graph.title, locale)}</h2>
        <p className="text-ink-soft">{pickText(skill.graph.summary, locale)}</p>
      </header>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <StepChip key={step.id} order={step.order} title={step.title} state="pending" critical={step.critical} />
        ))}
      </ol>
      <LinkButton href={`/coach/${skill.id}`} size="lg" className="mt-auto w-full">
        <Icon name="coach" size={20} />
        {t("skills.startCoaching")}
      </LinkButton>
    </Card>
  );
}
