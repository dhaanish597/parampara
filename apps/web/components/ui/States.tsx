"use client";

import type { ReactNode } from "react";

import { errorMessageKey } from "@/lib/api/errors";
import { useT } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/translate";

import { Badge } from "./Badge";
import { Button } from "./Button";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";
import { Skeleton } from "./Skeleton";

export function LoadingState({ label }: { label: MessageKey }) {
  const { t } = useT();
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4 py-2">
      <span className="text-ink-soft">{t(label)}</span>
      <Skeleton className="h-28" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border border-danger/40 bg-danger-soft p-5">
      <Icon name="alert" className="mt-0.5 shrink-0 text-danger" />
      <div className="flex flex-col gap-3">
        <span className="font-medium text-danger">{t(errorMessageKey(error))}</span>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry} className="self-start">
            <Icon name="refresh" size={16} />
            {t("error.retry")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({ label, icon = "spark", action }: { label: MessageKey; icon?: IconName; action?: ReactNode }) {
  const { t } = useT();
  return (
    <div className="bg-lattice flex flex-col items-center gap-4 rounded-[1.25rem] border border-dashed border-line bg-surface px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Icon name={icon} size={26} />
      </span>
      <p className="max-w-md text-ink-soft">{t(label)}</p>
      {action}
    </div>
  );
}

export function DemoTag() {
  const { t } = useT();
  return <Badge tone="saffron">{t("skills.demoData")}</Badge>;
}
