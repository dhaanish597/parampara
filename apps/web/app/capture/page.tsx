"use client";

/**
 * Master demonstration capture page `/capture` (BUILD_PLAN 25.2, T-024).
 * Records with on-device face blur, uploads to signed URL, finalizes, and starts compile.
 */
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClip, createSkill, finalizeClip, startCompile } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/AuthProvider";
import { putClipBlob, UploadFailedError } from "@/lib/capture/upload";
import { primaryOrgId } from "@/lib/auth/roles";
import { startBlurLoop, type BlurLoopHandle } from "@/lib/edge/blurLoop";
import { openCamera } from "@/lib/edge/camera";
import { loadVisionDetectors, type VisionDetectors } from "@/lib/edge/mediapipe";
import { createCanvasRecorder, type CanvasRecorderHandle, type RecordedClip } from "@/lib/edge/recorder";
import { useT } from "@/lib/i18n/I18nProvider";

export default function CapturePage() {
  const { t } = useT();
  const { api, me } = useAuth();
  const orgId = primaryOrgId(me);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<CanvasRecorderHandle | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<BlurLoopHandle | null>(null);
  const detRef = useRef<VisionDetectors | null>(null);
  const pendingRef = useRef<RecordedClip | null>(null);

  const [slug, setSlug] = useState("terminal-wiring");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [clipId, setClipId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(
    () => () => {
      loopRef.current?.stop();
      detRef.current?.close();
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );

  async function handleStart(): Promise<void> {
    setError(null);
    // A new recording discards the last failed upload, so retry cannot send the old clip.
    pendingRef.current = null;
    setCanRetry(false);
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      // Never record without a working face detector: unblurred video must not exist.
      const detectors = await loadVisionDetectors();
      if (!detectors.available) {
        setError(t("capture.blurUnavailable"));
        return;
      }
      detRef.current = detectors;
      const handle = await openCamera(video);
      streamRef.current = handle.stream;
      canvas.width = 640;
      canvas.height = 360;
      loopRef.current = startBlurLoop(video, canvas, detectors);
      const rec = createCanvasRecorder(canvas, handle.stream);
      recorderRef.current = rec;
      setSeconds(0);
      setRecording(true);
      rec.start();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    }
  }

  async function uploadPending(): Promise<void> {
    const recorded = pendingRef.current;
    if (!recorded || !orgId) return;
    setBusy("uploading");
    setError(null);
    setCanRetry(false);
    try {
      const mime = recorded.mimeType.split(";")[0] || "video/webm";
      const created = await createClip(api, { kind: "demo", mime, org_id: orgId });
      await putClipBlob(created.signed_url, recorded.blob, recorded.mimeType);
      await finalizeClip(api, created.clip_id, {
        blurred: true,
        duration_ms: recorded.durationMs,
        width: 640,
        height: 360,
        fps: 30,
      });
      pendingRef.current = null;
      setClipId(created.clip_id);
    } catch (err) {
      setError(err instanceof UploadFailedError ? t("capture.uploadFailed") : err instanceof Error ? err.message : t("error.generic"));
      setCanRetry(true);
    } finally {
      setBusy(null);
    }
  }

  async function handleStop(): Promise<void> {
    setRecording(false);
    loopRef.current?.stop();
    const rec = recorderRef.current;
    if (!rec || !orgId) return;
    try {
      pendingRef.current = await rec.stop();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
      return;
    }
    await uploadPending();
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
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="capture"
        title={t("capture.title")}
        subtitle={t("capture.subtitle")}
        chips={<Badge tone="ok" icon="eye" size="md">{t("capture.blurBadge")}</Badge>}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="bg-lattice-light relative overflow-hidden rounded-[1.5rem] bg-black shadow-lift">
          <video ref={videoRef} playsInline muted className="hidden" />
          <canvas ref={canvasRef} className="aspect-video w-full" />
          {recording ? (
            <span className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-danger px-3 py-1 font-mono text-sm font-semibold text-white">
              <span className="animate-beacon size-2.5 rounded-full bg-white" />
              REC {seconds}s
            </span>
          ) : null}
        </div>
        <Card className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-soft">{t("capture.slugLabel")}</span>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="min-h-touch rounded-xl border border-line bg-bg px-4"
            />
          </label>
          {!recording ? (
            <Button size="lg" disabled={busy !== null} onClick={() => void handleStart()}>
              <Icon name="capture" size={20} />
              {t("capture.startRecord")}
            </Button>
          ) : (
            <Button size="lg" variant="danger" onClick={() => void handleStop()}>
              {t("capture.stopRecord")}
            </Button>
          )}
          {clipId ? (
            <Button size="lg" loading={busy === "compiling"} disabled={busy !== null} onClick={() => void handleCompile()}>
              {busy === "compiling" ? t("capture.compiling") : t("capture.compileButton")}
            </Button>
          ) : null}
          {busy === "uploading" ? <p role="status" className="text-ink-soft">{t("capture.uploading")}</p> : null}
          {error ? <p role="alert" className="font-medium text-danger">{error}</p> : null}
          {canRetry && busy === null ? (
            <Button size="lg" variant="secondary" onClick={() => void uploadPending()}>
              {t("capture.retryUpload")}
            </Button>
          ) : null}
          {runId ? (
            <LinkButton href={`/skills/${runId}/review`} variant="secondary" size="lg">
              <Icon name="arrow" size={20} />
              {t("capture.openReview")}
            </LinkButton>
          ) : null}
        </Card>
      </div>
    </section>
  );
}
