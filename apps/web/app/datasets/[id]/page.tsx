"use client";

/**
 * Dataset detail & episode viewer page `/datasets/[id]` (BUILD_PLAN 25.2, T-041).
 * Displays data card, episode list, and episode viewer with hand skeleton & error/correction bands.
 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";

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
      <header className="flex flex-col gap-1">
        <h1 className="text-h1 font-semibold">{dataset.name}</h1>
        <p className="text-sm text-ink-soft">
          {dataset.format} · {dataset.scope} · {dataset.episode_count} episodes · {dataset.hours}h
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        {episodes.map((ep) => (
          <button
            key={ep.episode_index}
            type="button"
            onClick={() => setSelectedIdx(ep.episode_index)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${selectedIdx === ep.episode_index ? "border-accent bg-accent text-white" : "border-line bg-surface"}`}
          >
            #{ep.episode_index} · {ep.contributor_pseudonym} ({Math.round(ep.quality * 100)}%)
          </button>
        ))}
      </div>
      {activeEp ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">{t("dataset.viewerHeading")}</h2>
          <p className="text-xs text-ink-soft">{activeEp.language_instruction}</p>
          <div className="flex h-40 items-center justify-center rounded-xl bg-black/90 text-xs text-white">
            {t("dataset.skeletonPlaceholder")} ({activeEp.steps} steps · {activeEp.errors} err · {activeEp.corrections} corr)
          </div>
          {preview && preview.segments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {preview.segments.map((seg, idx) => (
                <span
                  key={`${seg.t_ms}-${idx}`}
                  className={`rounded px-2 py-0.5 ${seg.type === "risk" ? "bg-danger-soft text-danger" : "bg-surface-soft text-ink-soft"}`}
                >
                  {(seg.t_ms / 1000).toFixed(1)}s {seg.step_id ?? ""} {seg.type}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <article className="whitespace-pre-wrap rounded-2xl border border-line bg-surface p-4 text-xs">
        <h2 className="mb-2 text-sm font-semibold">{t("dataset.cardHeading")}</h2>
        {data_card_md}
      </article>
    </section>
  );
}
