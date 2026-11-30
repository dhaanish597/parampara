/**
 * Video frame capture helpers for Gemini Live (768x768 letterboxed, 1 fps)
 * and Verifier (1280px hi-res JPEG) (BUILD_PLAN 16.6 & 18.2, T-015).
 * Every frame is face-blurred on the device before encoding (BUILD_PLAN 17.1 & 27).
 */
import { drawBlurredFrame, type FaceBox } from "@/lib/edge/blur";
import { toPixelBoxes } from "@/lib/edge/blurLoop";

import {
  LIVE_FRAME_QUALITY,
  LIVE_FRAME_SIZE,
  VERIFY_FRAME_QUALITY,
  VERIFY_FRAME_WIDTH,
} from "./config";

export function captureLetterboxedJpegBase64(
  video: HTMLVideoElement,
  faces: readonly FaceBox[],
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
  ctx.translate(Math.round((size - dw) / 2), Math.round((size - dh) / 2));
  drawBlurredFrame(ctx, video, toPixelBoxes(faces, dw, dh), dw, dh);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? null;
}

export function captureVerifyFrameBase64(
  video: HTMLVideoElement,
  faces: readonly FaceBox[],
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
  const w = canvas.width;
  const h = canvas.height;
  drawBlurredFrame(ctx, video, toPixelBoxes(faces, w, h), w, h);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? null;
}
