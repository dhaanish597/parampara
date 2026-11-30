"use client";

/**
 * Consent Wallet and Worker Earnings page `/wallet` (BUILD_PLAN 21.4 & 23.5, T-035 & T-043).
 */
import { useCallback, useState } from "react";

import { ChainBadge } from "@/components/wallet/ChainBadge";
import { ConsentForm, type Scope } from "@/components/wallet/ConsentForm";
import { EarningsPanel } from "@/components/wallet/EarningsPanel";
import { Ledger } from "@/components/wallet/Ledger";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import {
  createConsent,
  getMyConsents,
  getMyEarnings,
  verifyConsentChain,
  type EarningsData,
  type MyConsentsData,
  type VerifyChainData,
} from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

interface WalletBundle {
  consents: MyConsentsData;
  chain: VerifyChainData;
  earnings: EarningsData;
}

export default function WalletPage() {
  const { t } = useT();
  const { api } = useAuth();
  const [tab, setTab] = useState<"consent" | "earnings">("consent");
  const [compAnswer, setCompAnswer] = useState<"yes" | "no" | null>(null);
  const [selectedScopes, setSelectedScopes] = useState<Scope[]>(["train_own_org"]);
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<WalletBundle> => {
    const [consents, chain, earnings] = await Promise.all([
      getMyConsents(api),
      verifyConsentChain(api),
      getMyEarnings(api),
    ]);
    return { consents, chain, earnings };
  }, [api]);

  const { state, reload } = useApiQuery(load, true);
  if (state.kind === "loading") return <LoadingState label="skills.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="wallet.emptyLedger" />;

  const { consents, chain, earnings } = state.data;

  function toggleScope(s: Scope): void {
    setSelectedScopes((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );
  }

  async function handleGrant(): Promise<void> {
    if (compAnswer !== "yes" || selectedScopes.length === 0 || !targetId.trim()) return;
    setBusy(true);
    setActionError(null);
    try {
      await createConsent(api, {
        action: "grant",
        target: { clip_id: targetId.trim() },
        scopes: selectedScopes,
        expires_at: null,
        notice_version: "consent-notice-v1",
        comprehension_passed: true,
      });
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(clipId: string, scope: Scope): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await createConsent(api, {
        action: "revoke",
        target: { clip_id: clipId },
        scopes: [scope],
        expires_at: null,
        notice_version: "consent-notice-v1",
        comprehension_passed: true,
      });
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  const canGrant = compAnswer === "yes" && selectedScopes.length > 0 && targetId.trim().length > 0 && !busy;

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="wallet"
        title={t("wallet.title")}
        subtitle={t("wallet.subtitle")}
        chips={<Badge tone="saffron" icon="alert" size="md">{t("wallet.testBadge")}</Badge>}
      />
      <div role="group" className="flex gap-2 rounded-2xl border border-line bg-surface p-1.5 sm:w-fit">
        <Button variant={tab === "consent" ? "primary" : "ghost"} onClick={() => setTab("consent")} className="flex-1">
          {t("wallet.tabConsent")}
        </Button>
        <Button variant={tab === "earnings" ? "primary" : "ghost"} onClick={() => setTab("earnings")} className="flex-1">
          {t("wallet.tabEarnings")}
        </Button>
      </div>
      {tab === "earnings" ? (
        <EarningsPanel earnings={earnings} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <ConsentForm
            compAnswer={compAnswer}
            onAnswer={setCompAnswer}
            selectedScopes={selectedScopes}
            onToggleScope={toggleScope}
            targetId={targetId}
            onTargetChange={setTargetId}
            canGrant={canGrant}
            busy={busy}
            onGrant={() => void handleGrant()}
            error={actionError}
          />
          <div className="flex flex-col gap-5">
            <ChainBadge chain={chain} />
            <Ledger byClip={consents.effective_by_clip} busy={busy} onRevoke={(cid, sc) => void handleRevoke(cid, sc)} />
          </div>
        </div>
      )}
    </section>
  );
}
