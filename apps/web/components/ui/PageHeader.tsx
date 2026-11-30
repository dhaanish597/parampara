import type { ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

/** Page title block: icon tile, display heading, subtitle, context chips and actions. */
export function PageHeader({
  title,
  subtitle,
  icon,
  chips,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  chips?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="relative mb-6 animate-rise overflow-hidden rounded-[1.5rem] border border-line bg-surface px-5 py-6 shadow-card sm:px-8 sm:py-8">
      <div aria-hidden="true" className="bg-lattice pointer-events-none absolute inset-y-0 right-0 w-2/5 opacity-80 [mask-image:linear-gradient(to_left,black,transparent)]" />
      <div className="relative flex flex-wrap items-start gap-4">
        {icon ? (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white shadow-crisp">
            <Icon name={icon} size={24} />
          </span>
        ) : null}
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-h1 text-balance">{title}</h1>
          {subtitle ? <p className="mt-2 max-w-2xl text-ink-soft">{subtitle}</p> : null}
          {chips ? <div className="mt-4 flex flex-wrap gap-2">{chips}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
