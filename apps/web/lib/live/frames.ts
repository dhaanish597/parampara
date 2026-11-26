/**
 * Video frame capture helpers for Gemini Live (768x768 letterboxed, 1 fps)
 * and Verifier (1280px hi-res JPEG) (BUILD_PLAN 16.6 & 18.2, T-015).
 */

import {
  LIVE_FRAME_QUALITY,
  LIVE_FRAME_SIZE,
  VERIFY_FRAME_QUALITY,
  VERIFY_FRAME_WIDTH,
} from "./config";

export function captureLetterboxedJpegBase64(
  video: HTMLVideoElement,
  size = LIVE_FRAME_SIZE,
  quality = LIVE_FRAME_QUALITY,
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0 || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);
  const scale = Math.min(size / vw, size / vh);
  const dw = Math.round(vw * scale);
  const dh = Math.round(vh * scale);
  ctx.drawImage(video, Math.round((size - dw) / 2), Math.round((size - dh) / 2), dw, dh);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? null;
}

export function captureVerifyFrameBase64(
  video: HTMLVideoElement,
  maxWidth = VERIFY_FRAME_WIDTH,
  quality = VERIFY_FRAME_QUALITY,
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0 || typeof document === "undefined") return null;
  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(vw * scale));
  canvas.height = Math.max(1, Math.round(vh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? null;
}
