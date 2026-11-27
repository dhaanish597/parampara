"use client";

/**
 * Robotics Lab Data Room page `/lab` (BUILD_PLAN 23.4 & 25.2, T-043).
 */
import Link from "next/link";
import { useCallback, useState } from "react";
import type { Dataset } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { listDatasets, purchaseLicence } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { primaryOrgId } from "@/lib/auth/roles";
import { useT } from "@/lib/i18n/I18nProvider";

export default function LabDataRoomPage() {
  const { t } = useT();
  const { api, me } = useAuth();
  const orgId = primaryOrgId(me);
  const load = useCallback(() => listDatasets(api), [api]);
  const { state, reload } = useApiQuery(load, true);
  const [priceRupees, setPriceRupees] = useState("10000");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.kind === "loading") return <LoadingState label="skills.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data || state.data.length === 0) return <EmptyState label="lab.empty" />;

  async function handleLicense(ds: Dataset): Promise<void> {
    if (!orgId) return;
    setBusyId(ds.id);
    setError(null);
    setWatermark(null);
    try {
      const paise = Math.max(100, Math.round(Number(priceRupees || "10000") * 100));
      const scope =
        ds.scope === "robotics_commercial" ? "robotics_commercial" : "robotics_research";
      const res = await purchaseLicence(api, {
        dataset_id: ds.id,
        buyer_org_id: orgId,
        scope,
        price_paise: paise,
      });
      setWatermark(res.licence.watermark_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h1 font-semibold">{t("lab.title")}</h1>
      <p className="text-xs text-ink-soft">{t("lab.fixedTerms")}</p>
      {watermark ? (
        <div className="rounded-xl border border-ok bg-ok-soft p-3 text-sm text-ok">
          {t("lab.licensedBanner", { watermark })}
        </div>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-ink-soft">{t("lab.priceLabel")}</span>
        <input
          type="number"
          min={1}
          value={priceRupees}
          onChange={(e) => setPriceRupees(e.target.value)}
          className="w-40 rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-sm"
        />
      </label>
      <div className="flex flex-col gap-3">
        {state.data.map((ds) => (
          <article key={ds.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
            <header className="flex items-center justify-between">
              <h2 className="font-semibold">{ds.name}</h2>
              <span className="rounded bg-surface-soft px-2 py-0.5 text-xs">{ds.scope}</span>
            </header>
            <p className="text-xs text-ink-soft">
              {ds.episode_count} episodes · {ds.hours}h · {ds.format}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/datasets/${ds.id}`}
                className="inline-flex min-h-touch items-center rounded-xl border border-line px-3 py-1.5 text-xs font-medium"
              >
                {t("lab.viewEpisodes")}
              </Link>
              <Button disabled={busyId !== null || !orgId} onClick={() => void handleLicense(ds)}>
                {t("lab.licenseButton")}
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
