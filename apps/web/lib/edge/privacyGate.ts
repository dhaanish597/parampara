/**
 * Fail-closed face scan for any frame that leaves the device from the coach
 * flow (BUILD_PLAN 17.1 and 27). Pure: no browser APIs, so it is unit tested.
 * No ready detector, or a detector error, means the frame is not sent.
 */
import type { FaceBox } from "./blur";

export interface FaceDetectorLike<S> {
  readonly available: boolean;
  detectFaces(source: S, tsMs: number): FaceBox[];
}

export type FaceScan =
  | { ok: true; faces: FaceBox[] }
  | { ok: false; reason: "not_ready" | "error" };

/** Returns normalised (0 to 1) face boxes, or why the frame must be held back. */
export function scanFacesForUpload<S>(
  detector: FaceDetectorLike<S> | null,
  source: S,
  tsMs: number,
): FaceScan {
  if (!detector || !detector.available) return { ok: false, reason: "not_ready" };
  try {
    return { ok: true, faces: detector.detectFaces(source, tsMs) };
  } catch {
    return { ok: false, reason: "error" };
  }
}
