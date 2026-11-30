"use client";

import type { VerifyChainData } from "@/lib/api/endpoints";
import { useT } from "@/lib/i18n/I18nProvider";

import { Card } from "../ui/Card";
import { Icon } from "../ui/Icon";

/** Hash-chain status: the consent ledger is append-only and tamper-evident. */
export function ChainBadge({ chain }: { chain: VerifyChainData }) {
  const { t } = useT();
  return (
    <Card tone={chain.ok ? "ok" : "danger"} className="flex items-center gap-4 !py-4">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full text-white ${chain.ok ? "bg-ok" : "bg-danger"}`}>
        <Icon name={chain.ok ? "chain" : "alert"} size={22} />
      </span>
      <div className="min-w-0">
        <p className="font-bold">{chain.ok ? t("wallet.ledgerVerified") : t("wallet.chainBroken")}</p>
        {chain.ok ? (
          <p className="break-all font-mono text-xs text-ink-soft">
            {t("wallet.chainVerified", { length: chain.length, hash: chain.head_hash.slice(0, 12) })}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
