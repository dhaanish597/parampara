"use client";

import type { Dataset } from "@parampara/contracts";

import { useT } from "@/lib/i18n/I18nProvider";

import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { Card } from "../ui/Card";
import { Icon } from "../ui/Icon";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-bg px-3 py-2.5">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="mt-0.5 font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** One catalogue entry in the data room: consent scope, size and the licence call to action. */
export function DatasetCard({
  dataset,
  busy,
  disabled,
  onLicense,
}: {
  dataset: Dataset;
  busy: boolean;
  disabled: boolean;
  onLicense: () => void;
}) {
  const { t } = useT();
  return (
    <Card as="article" interactive className="flex flex-col gap-4">
      <header className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white shadow-crisp">
          <Icon name="database" size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-h2 break-words">{dataset.name}</h2>
          <Badge tone="ok" icon="check" className="mt-2">{t(`wallet.scope.${dataset.scope}`)}</Badge>
        </div>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <Fact label={t("lab.stat.episodes")} value={String(dataset.episode_count)} />
        <Fact label={t("lab.stat.hours")} value={`${dataset.hours}h`} />
        <Fact label={t("lab.stat.format")} value={dataset.format} />
      </dl>
      <div className="mt-auto flex flex-wrap gap-2">
        <LinkButton href={`/datasets/${dataset.id}`} variant="secondary" className="flex-1">
          <Icon name="eye" size={18} />
          {t("lab.viewEpisodes")}
        </LinkButton>
        <Button loading={busy} disabled={disabled} onClick={onLicense} className="flex-1">
          {t("lab.licenseButton")}
        </Button>
      </div>
    </Card>
  );
}
