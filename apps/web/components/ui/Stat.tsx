import type { ReactNode } from "react";

import { Card } from "./Card";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";

const TILE: Record<"accent" | "saffron" | "ok" | "warn", string> = {
  accent: "bg-accent-soft text-accent",
  saffron: "bg-saffron-soft text-saffron-strong",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
};

/** Big number with a label. `value` stays one text node so it reads cleanly in tests and screen readers. */
export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "accent",
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: IconName;
  tone?: keyof typeof TILE;
  children?: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        {icon ? (
          <span className={`flex size-8 items-center justify-center rounded-lg ${TILE[tone]}`}>
            <Icon name={icon} size={16} />
          </span>
        ) : null}
        <span className="min-w-0">{label}</span>
      </div>
      <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="text-sm text-ink-soft">{hint}</p> : null}
      {children}
    </Card>
  );
}
