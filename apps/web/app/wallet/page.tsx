"use client";

/**
 * Consent Wallet and Worker Earnings page `/wallet` (BUILD_PLAN 21.4 & 23.5, T-035 & T-043).
 */
import { useCallback, useState } from "react";
import type { ConsentRequest } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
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

type Scope = ConsentRequest["scopes"][number];
const ALL_SCOPES: readonly Scope[] = [
  "train_own_org",
  "train_other_employers",
  "robotics_research",
  "robotics_commercial",
];

const NOTICE_HI =
  "आपका वीडियो शुरू में निजी रहता है और चेहरा धुंधला होता है। आप कभी भी अपनी सहमति वापस ले सकते हैं।";

function speakHindiNotice(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(NOTICE_HI);
  utter.lang = "hi-IN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

interface WalletBundle {
  consents: MyConsentsData;
  chain: VerifyChainData;
  earnings: EarningsData;
}

function EarningsTab({ earnings }: { earnings: EarningsData }) {
  const { t } = useT();
  const rupees = (earnings.total_paise / 100).toFixed(2);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-h2 font-bold">{t("wallet.earningsTotal", { rupees })}</p>
        <p className="mt-1 text-xs text-ink-soft">{t("wallet.testModeNote")}</p>
      </div>
      {earnings.royalty_events.length === 0 ? (
        <p className="text-sm text-ink-soft">{t("wallet.noEarnings")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {earnings.royalty_events.map((ev) => (
            <li key={ev.id} className="flex items-center justify-between rounded-xl border border-line bg-surface p-3 text-sm">
              <div>
                <p className="font-medium">{ev.role}</p>
                <p className="font-mono text-xs text-ink-soft">{ev.licence_id.slice(0, 12)}</p>
              </div>
              <span className="font-semibold">₹{(ev.amount_paise / 100).toFixed(2)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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
    <section className="flex flex-col gap-4">
      <h1 className="text-h1 font-semibold">{t("wallet.title")}</h1>
      <div className="flex gap-2">
        <Button variant={tab === "consent" ? "primary" : "secondary"} onClick={() => setTab("consent")}>
          {t("wallet.tabConsent")}
        </Button>
        <Button variant={tab === "earnings" ? "primary" : "secondary"} onClick={() => setTab("earnings")}>
          {t("wallet.tabEarnings")}
        </Button>
      </div>
      {tab === "earnings" ? (
        <EarningsTab earnings={earnings} />
      ) : (
        <>
          <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${chain.ok ? "border-ok bg-ok-soft text-ok" : "border-danger bg-danger-soft text-danger"}`}>
            {chain.ok
              ? t("wallet.chainVerified", { length: chain.length, hash: chain.head_hash.slice(0, 12) })
              : t("wallet.chainBroken")}
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{t("wallet.noticeHeading")}</h2>
              <Button variant="secondary" onClick={speakHindiNotice}>{t("wallet.playNotice")}</Button>
            </div>
            <p className="text-xs text-ink-soft">{t("wallet.unlearnNote")}</p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="font-medium">{t("wallet.compQuestion")}</legend>
              <div className="flex gap-2">
                <Button variant={compAnswer === "yes" ? "primary" : "secondary"} onClick={() => setCompAnswer("yes")}>
                  {t("wallet.yes")}
                </Button>
                <Button variant={compAnswer === "no" ? "primary" : "secondary"} onClick={() => setCompAnswer("no")}>
                  {t("wallet.no")}
                </Button>
              </div>
            </fieldset>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-ink-soft">{t("wallet.targetLabel")}</span>
              <input
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="flex flex-col gap-1.5">
              {ALL_SCOPES.map((sc) => (
                <label key={sc} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(sc)}
                    onChange={() => toggleScope(sc)}
                  />
                  <span>{t(`wallet.scope.${sc}`)}</span>
                </label>
              ))}
            </div>
            <Button disabled={!canGrant} onClick={() => void handleGrant()}>
              {t("wallet.grantButton")}
            </Button>
            {actionError ? <p className="text-xs text-danger">{actionError}</p> : null}
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">{t("wallet.ledgerHeading")}</h2>
            {Object.entries(consents.effective_by_clip).length === 0 ? (
              <p className="text-sm text-ink-soft">{t("wallet.emptyLedger")}</p>
            ) : (
              Object.entries(consents.effective_by_clip).map(([cid, scopes]) => (
                <div key={cid} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 text-xs">
                  <span className="font-mono text-ink-soft">{cid}</span>
                  <div className="flex flex-wrap gap-2">
                    {scopes.map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevoke(cid, sc as Scope)}
                        className="rounded-full border border-line bg-bg px-2.5 py-1 hover:border-danger"
                      >
                        {sc} · {t("wallet.revokeButton")}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
