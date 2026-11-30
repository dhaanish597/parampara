import type { ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

export type BadgeTone = "neutral" | "accent" | "ok" | "warn" | "danger" | "saffron";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-surface-soft text-ink-soft ring-line",
  accent: "bg-accent-soft text-accent-strong ring-accent/20",
  ok: "bg-ok-soft text-ok ring-ok/25",
  warn: "bg-warn-soft text-warn ring-warn/25",
  danger: "bg-danger-soft text-danger ring-danger/25",
  saffron: "bg-saffron-soft text-saffron-strong ring-saffron/40",
};

/** Small status pill / evidence chip. Colour is never the only signal: pass an icon or text. */
export function Badge({
  tone = "neutral",
  icon,
  size = "sm",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  icon?: IconName;
  size?: "sm" | "md";
  children: ReactNode;
  className?: string;
}) {
  const sizing = size === "md" ? "px-3 py-1.5 text-sm" : "px-2.5 py-0.5 text-xs";
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset ${sizing} ${TONES[tone]} ${className}`}>
      {icon ? <Icon name={icon} size={size === "md" ? 16 : 14} /> : null}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

export { Badge as Chip };
