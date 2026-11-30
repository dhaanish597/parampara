"use client";

/**
 * Dataset detail & episode viewer page `/datasets/[id]` (BUILD_PLAN 25.2, T-041).
 * Displays data card, episode list, and episode viewer with hand skeleton & error/correction bands.
 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { EpisodeViewer } from "@/components/datasets/EpisodeViewer";
import { Badge } from "@/components/ui/Badge";
import { Card, CardTitle } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import {
  getDatasetDetail,
  getEpisodePreview,
  type EpisodePreviewData,
} from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

export default function DatasetDetailPage() {
  const params = useParams<{ id: string }>();
  const datasetId = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const { api } = useAuth();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [preview, setPreview] = useState<EpisodePreviewData | null>(null);

  const load = useCallback(() => getDatasetDetail(api, datasetId), [api, datasetId]);
  const { state, reload } = useApiQuery(load, datasetId.length > 0);

  useEffect(() => {
    if (state.kind !== "ready" || !state.data || state.data.episodes.length === 0) return;
    let active = true;
    void getEpisodePreview(api, datasetId, selectedIdx)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [api, datasetId, selectedIdx, state]);

  if (state.kind === "loading") return <LoadingState label="skills.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="error.notFound" />;

  const { dataset, episodes, data_card_md } = state.data;
  const activeEp = episodes[selectedIdx] ?? episodes[0];

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="database"
        title={dataset.name}
        subtitle={`${dataset.format} · ${dataset.episode_count} episodes · ${dataset.hours}h`}
        chips={<Badge tone="ok" icon="check" size="md">{t(`wallet.scope.${dataset.scope}`)}</Badge>}
      />
      <div role="group" className="flex flex-wrap gap-2">
        {episodes.map((ep) => (
          <button
            key={ep.episode_index}
            type="button"
            aria-pressed={selectedIdx === ep.episode_index}
            onClick={() => setSelectedIdx(ep.episode_index)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${selectedIdx === ep.episode_index ? "border-accent bg-accent text-white shadow-crisp" : "border-line bg-surface hover:bg-accent-soft/60"}`}
          >
            #{ep.episode_index} · {ep.contributor_pseudonym} ({Math.round(ep.quality * 100)}%)
          </button>
        ))}
      </div>
      {activeEp ? (
        <Card className="flex flex-col gap-3">
          <CardTitle icon="eye">{t("dataset.viewerHeading")}</CardTitle>
          <p className="text-ink-soft">{activeEp.language_instruction}</p>
          <EpisodeViewer key={activeEp.episode_index} preview={preview} fallbackDurationMs={activeEp.duration_ms} />
          <p className="text-sm font-medium text-ink-soft">
            {activeEp.steps} steps · {activeEp.errors} err · {activeEp.corrections} corr
          </p>
        </Card>
      ) : null}
      <Card as="article">
        <CardTitle icon="database">{t("dataset.cardHeading")}</CardTitle>
        <div className="whitespace-pre-wrap text-sm text-ink-soft">{data_card_md}</div>
      </Card>
    </section>
  );
}
