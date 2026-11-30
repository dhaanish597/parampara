/**
 * The only path for coach-flow frames that leave the device (Gemini Live and
 * the verifier). Faces are blurred on the device first; when the face detector
 * is not ready or fails, the frame is held back (BUILD_PLAN 17.1 and 27).
 * Hand tracking and on-device rules keep reading the raw local video.
 */
import type { VisionDetectors } from "@/lib/edge/mediapipe";
import { scanFacesForUpload } from "@/lib/edge/privacyGate";
import { captureLetterboxedJpegBase64, captureVerifyFrameBase64 } from "@/lib/live/frames";

export type UplinkFrame =
  | { status: "ok"; b64: string }
  | { status: "held" }
  | { status: "no_frame" };

export function captureUplinkFrame(
  kind: "live" | "verify",
  video: HTMLVideoElement | null,
  detectors: VisionDetectors | null,
): UplinkFrame {
  if (!video || video.videoWidth <= 0) return { status: "no_frame" };
  const scan = scanFacesForUpload(detectors, video, performance.now());
  if (!scan.ok) return { status: "held" };
  const b64 = kind === "live"
    ? captureLetterboxedJpegBase64(video, scan.faces)
    : captureVerifyFrameBase64(video, scan.faces);
  return b64 ? { status: "ok", b64 } : { status: "no_frame" };
}
