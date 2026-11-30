import type { ElementType, HTMLAttributes, ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

type Tone = "default" | "soft" | "ink" | "ok" | "danger" | "saffron";

const TONES: Record<Tone, string> = {
  default: "border-line bg-surface text-ink",
  soft: "border-line bg-surface-soft text-ink",
  ink: "border-accent-strong bg-accent-strong text-white",
  ok: "border-ok/40 bg-ok-soft text-ink",
  danger: "border-danger/40 bg-danger-soft text-ink",
  saffron: "border-saffron/50 bg-saffron-soft text-ink",
};

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  tone?: Tone;
  interactive?: boolean;
  padded?: boolean;
}

export function Card({ as: Tag = "div", tone = "default", interactive = false, padded = true, className = "", ...props }: CardProps) {
  return (
    <Tag
      {...props}
      className={`relative min-w-0 rounded-[1.25rem] border shadow-card ${TONES[tone]} ${padded ? "p-5" : ""} ${interactive ? "lift" : ""} ${className}`}
    />
  );
}

/** Section heading inside a card: optional icon tile on the left, action on the right. */
export function CardTitle({ icon, children, action }: { icon?: IconName; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      {icon ? (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <h2 className="min-w-0 flex-1 text-h3">{children}</h2>
      {action}
    </div>
  );
}
