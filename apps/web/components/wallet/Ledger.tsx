"use client";

import { useT } from "@/lib/i18n/I18nProvider";

import { Card, CardTitle } from "../ui/Card";
import { Icon } from "../ui/Icon";
import type { Scope } from "./ConsentForm";

type RevokeFn = (clipId: string, scope: Scope) => void;

function LedgerRow({ cid, scopes, busy, onRevoke }: { cid: string; scopes: string[]; busy: boolean; onRevoke: RevokeFn }) {
  const { t } = useT();
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-4">
      <span className="flex items-center gap-2 break-all font-mono text-xs text-ink-soft">
        <Icon name="play" size={14} />
        {cid}
      </span>
      <div className="flex flex-wrap gap-2">
        {scopes.map((sc) => (
          <button
            key={sc}
            type="button"
            disabled={busy}
            onClick={() => onRevoke(cid, sc as Scope)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger disabled:opacity-55"
          >
            {sc} · {t("wallet.revokeButton")}
          </button>
        ))}
      </div>
    </li>
  );
}

export function Ledger({ byClip, busy, onRevoke }: { byClip: Record<string, string[]>; busy: boolean; onRevoke: RevokeFn }) {
  const { t } = useT();
  const entries = Object.entries(byClip);
  return (
    <Card>
      <CardTitle icon="chain">{t("wallet.ledgerHeading")}</CardTitle>
      {entries.length === 0 ? (
        <p className="text-ink-soft">{t("wallet.emptyLedger")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {entries.map(([cid, scopes]) => (
            <LedgerRow key={cid} cid={cid} scopes={scopes} busy={busy} onRevoke={onRevoke} />
          ))}
        </ul>
      )}
    </Card>
  );
}
