"use client";

/**
 * Episode viewer (BUILD_PLAN 23, 25.2): optional signed video, hand-skeleton canvas
 * overlay synced to the scrubber, and step / error / correction timeline.
 * Without a real keypoint track a deterministic demo track is drawn, for seeded demo data only.
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { DemoTag } from "@/components/ui/States";
import type { EpisodePreviewData } from "@/lib/api/endpointsExtra";
import { deriveBands } from "@/lib/edge/episodeBands";
import { EpisodeTimeline } from "./EpisodeTimeline";
import { demoKeypointFrame, drawSkeleton } from "@/lib/edge/handSkeleton";
import { useT } from "@/lib/i18n/I18nProvider";

const CANVAS_W = 640;
const CANVAS_H = 360;
const TICK_MS = 100;

function usePlayback(durationMs: number) {
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setTimeMs((cur) => {
        const next = cur + TICK_MS;
        if (next >= durationMs) { setPlaying(false); return durationMs; }
        return next;
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, durationMs]);
  return { timeMs, setTimeMs, playing, setPlaying };
}

interface ControlsProps {
  timeMs: number;
  durationMs: number;
  playing: boolean;
  onToggle: () => void;
  onSeek: (ms: number) => void;
}

function PlaybackControls({ timeMs, durationMs, playing, onToggle, onSeek }: ControlsProps) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => onToggle()} className="min-h-touch rounded-xl border border-line bg-surface px-4 text-sm font-semibold shadow-card hover:bg-accent-soft/50">
        {playing ? t("dataset.pause") : t("dataset.play")}
      </button>
      <input
        type="range" min={0} max={durationMs} step={TICK_MS} value={timeMs}
        aria-label={t("dataset.scrub")}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="w-full"
      />
      <span className="font-mono text-sm font-semibold">{(timeMs / 1000).toFixed(1)}s</span>
    </div>
  );
}

export function EpisodeViewer({ preview, fallbackDurationMs }: { preview: EpisodePreviewData | null; fallbackDurationMs: number }) {
  const { t } = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const segments = useMemo(() => preview?.segments ?? [], [preview]);
  const bands = useMemo(() => deriveBands(segments), [segments]);
  const maxEvent = segments.reduce((m, s) => Math.max(m, s.t_ms), 0);
  const durationMs = Math.max(1, preview?.duration_ms ?? (fallbackDurationMs || maxEvent));
  const { timeMs, setTimeMs, playing, setPlaying } = usePlayback(durationMs);
  const videoUrl = preview?.video_url ?? null;
  const showDemo = Boolean(preview?.is_demo) && !preview?.keypoints_url;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (Math.abs(v.currentTime * 1000 - timeMs) > 300) v.currentTime = timeMs / 1000;
    if (playing) void v.play().catch(() => undefined);
    else v.pause();
  }, [timeMs, playing]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    if (showDemo) drawSkeleton(ctx, demoKeypointFrame(timeMs, durationMs), CANVAS_W, CANVAS_H);
    else ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  }, [timeMs, durationMs, showDemo]);

  return (
    <div className="flex flex-col gap-2">
      <div className="bg-lattice-light relative aspect-video w-full overflow-hidden rounded-2xl bg-accent-strong">
        {videoUrl ? <video ref={videoRef} src={videoUrl} muted playsInline className="absolute inset-0 h-full w-full object-contain" /> : null}
        <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} className="absolute inset-0 h-full w-full" />
        {!videoUrl ? <p className="absolute bottom-2 left-2 text-xs text-white">{t("dataset.noVideo")}</p> : null}
        {showDemo ? <span className="absolute right-2 top-2"><DemoTag /></span> : null}
      </div>
      <PlaybackControls timeMs={timeMs} durationMs={durationMs} playing={playing} onToggle={() => setPlaying((p) => !p)} onSeek={setTimeMs} />
      <EpisodeTimeline bands={bands} durationMs={durationMs} />
    </div>
  );
}
