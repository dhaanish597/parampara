"use client";

/**
 * Two-key evidence chips with expandable predicate results and manual confirm
 * after two consecutive unavailable verdicts (BUILD_PLAN 18.3-18.4, T-020 AC3).
 */
import { useState } from "react";
import type { VerifierVerdict } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { ChipStatus } from "@/lib/coach/machine";
import { useT } from "@/lib/i18n/I18nProvider";

export interface EvidencePanelProps {
  readonly phoneCheck: ChipStatus;
  readonly aiCheck: ChipStatus;
  readonly verdict: VerifierVerdict | null;
  readonly manualConfirmAllowed: boolean;
  readonly onManualConfirm: () => void;
}

const CHIP_STYLES: Record<ChipStatus, string> = {
  waiting: "border-line bg-surface text-ink-soft",
  pass: "border-ok/50 bg-ok-soft text-ok",
  fail: "border-danger/50 bg-danger-soft text-danger",
  unavailable: "border-warn/50 bg-warn-soft text-warn",
};

function PredicateList({ verdict }: { verdict: VerifierVerdict }) {
  const { t } = useT();
  return (
    <ul className="flex flex-col gap-1.5 border-t border-line pt-2 text-xs">
      {verdict.predicate_results.map((pr) => (
        <li key={pr.predicate_id} className="flex items-start justify-between gap-2">
          <span className="text-ink-soft">{pr.evidence}</span>
          <span className={pr.pass ? "font-semibold text-ok" : "font-semibold text-danger"}>
            {pr.pass ? t("evidence.status.pass") : t("evidence.status.fail")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function EvidencePanel({
  phoneCheck, aiCheck, verdict, manualConfirmAllowed, onManualConfirm,
}: EvidencePanelProps) {
  const { t } = useT();
  const [expanded, setExpanded] = useState(false);
  return (
    <section aria-label={t("evidence.title")} className="flex flex-col gap-2 rounded-[1.25rem] border border-line bg-surface p-3 shadow-card">
      <div className="grid grid-cols-2 gap-2">
        <div className={`flex min-h-touch items-center justify-between rounded-xl border px-3 py-2 text-sm font-medium ${CHIP_STYLES[phoneCheck]}`}>
          <span>{t("evidence.phoneCheck")}</span>
          <span>{t(`evidence.status.${phoneCheck}`)}</span>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className={`flex min-h-touch items-center justify-between rounded-xl border px-3 py-2 text-sm font-medium ${CHIP_STYLES[aiCheck]}`}
        >
          <span>{t("evidence.aiCheck")}</span>
          <span className="flex items-center gap-1">{t(`evidence.status.${aiCheck}`)}<Icon name="chevron" size={14} className={expanded ? "rotate-90" : ""} /></span>
        </button>
      </div>
      {expanded && verdict ? <PredicateList verdict={verdict} /> : null}
      {manualConfirmAllowed ? (
        <Button variant="secondary" onClick={onManualConfirm}>{t("evidence.manualConfirm")}</Button>
      ) : null}
    </section>
  );
}
