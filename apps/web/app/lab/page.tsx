"use client";

/**
 * Robotics Lab Data Room page `/lab` (BUILD_PLAN 23.4 & 25.2, T-043).
 */
import { useCallback, useState } from "react";
import type { Dataset } from "@parampara/contracts";

import { DatasetCard } from "@/components/lab/DatasetCard";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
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
  if (!state.data || state.data.length === 0) return <EmptyState icon="database" label="lab.empty" />;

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
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="lab"
        title={t("lab.title")}
        subtitle={t("lab.subtitle")}
        chips={<Badge tone="saffron" icon="alert" size="md">{t("wallet.testBadge")}</Badge>}
      />
      <Card tone="soft" className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <p className="flex items-start gap-3 text-ink-soft">
          <Icon name="lock" size={20} className="mt-1 shrink-0 text-accent" />
          {t("lab.fixedTerms")}
        </p>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-ink-soft">{t("lab.priceLabel")}</span>
          <input
            type="number"
            min={1}
            value={priceRupees}
            onChange={(e) => setPriceRupees(e.target.value)}
            className="min-h-touch w-full rounded-xl border border-line bg-surface px-4 font-mono lg:w-48"
          />
        </label>
      </Card>
      {watermark ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-ok/40 bg-ok-soft p-4 font-semibold text-ok">
          <Icon name="check" />
          {t("lab.licensedBanner", { watermark })}
        </div>
      ) : null}
      {error ? <p role="alert" className="font-medium text-danger">{error}</p> : null}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {state.data.map((ds) => (
          <DatasetCard
            key={ds.id}
            dataset={ds}
            busy={busyId === ds.id}
            disabled={busyId !== null || !orgId}
            onLicense={() => void handleLicense(ds)}
          />
        ))}
      </div>
    </section>
  );
}
