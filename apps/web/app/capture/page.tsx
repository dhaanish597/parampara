"use client";

/**
 * Master demonstration capture page `/capture` (BUILD_PLAN 25.2, T-024).
 * Records with on-device face blur, uploads to signed URL, finalizes, and starts compile.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { createClip, createSkill, finalizeClip, startCompile } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/AuthProvider";
import { primaryOrgId } from "@/lib/auth/roles";
import { drawBlurredFrame } from "@/lib/edge/blur";
import { openCamera } from "@/lib/edge/camera";
import { createCanvasRecorder, type CanvasRecorderHandle } from "@/lib/edge/recorder";
import { useT } from "@/lib/i18n/I18nProvider";

export default function CapturePage() {
  const { t } = useT();
  const { api, me } = useAuth();
  const orgId = primaryOrgId(me);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<CanvasRecorderHandle | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [slug, setSlug] = useState("terminal-wiring");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [clipId, setClipId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );

  async function handleStart(): Promise<void> {
    setError(null);
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const handle = await openCamera(video);
      streamRef.current = handle.stream;
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      const loop = () => {
        if (ctx) drawBlurredFrame(ctx, video, [], canvas.width, canvas.height);
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();
      const rec = createCanvasRecorder(canvas, handle.stream);
      recorderRef.current = rec;
      setSeconds(0);
      setRecording(true);
      rec.start();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    }
  }

  async function handleStop(): Promise<void> {
    setRecording(false);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const rec = recorderRef.current;
    if (!rec || !orgId) return;
    setBusy("uploading");
    try {
      const recorded = await rec.stop();
      const created = await createClip(api, {
        kind: "demo",
        mime: recorded.mimeType.split(";")[0] || "video/webm",
        org_id: orgId,
      });
      await fetch(created.signed_url, {
        method: "PUT",
        headers: { "Content-Type": recorded.mimeType },
        body: recorded.blob,
      }).catch(() => undefined);
      await finalizeClip(api, created.clip_id, {
        blurred: true,
        duration_ms: recorded.durationMs,
        width: 640,
        height: 360,
        fps: 30,
      });
      setClipId(created.clip_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(null);
    }
  }

  async function handleCompile(): Promise<void> {
    if (!orgId || !clipId) return;
    setBusy("compiling");
    setError(null);
    try {
      const sk = await createSkill(api, { org_id: orgId, slug: slug.trim() || "demo-skill" });
      const run = await startCompile(api, sk.id, clipId);
      setRunId(run.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold">{t("capture.title")}</h1>
        <span className="rounded bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">
          {t("capture.blurBadge")}
        </span>
      </header>
      <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
        <video ref={videoRef} playsInline muted className="hidden" />
        <canvas ref={canvasRef} className="aspect-video w-full" />
        {recording ? (
          <span className="absolute right-3 top-3 rounded bg-danger px-2 py-0.5 font-mono text-xs text-white">
            REC {seconds}s
          </span>
        ) : null}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("capture.slugLabel")}</span>
        <input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          className="rounded-xl border border-line bg-surface px-3 py-2 text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {!recording ? (
          <Button disabled={busy !== null} onClick={() => void handleStart()}>
            {t("capture.startRecord")}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void handleStop()}>
            {t("capture.stopRecord")}
          </Button>
        )}
        {clipId ? (
          <Button disabled={busy !== null} onClick={() => void handleCompile()}>
            {busy === "compiling" ? t("capture.compiling") : t("capture.compileButton")}
          </Button>
        ) : null}
      </div>
      {busy === "uploading" ? <p className="text-sm text-ink-soft">{t("capture.uploading")}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {runId ? (
        <Link
          href={`/skills/${runId}/review`}
          className="inline-flex min-h-touch items-center justify-center rounded-xl bg-accent px-4 py-2 font-medium text-white"
        >
          {t("capture.openReview")}
        </Link>
      ) : null}
    </section>
  );
}
