/**
 * Lazy MediaPipe Tasks Vision loader (HandLandmarker + FaceDetector)
 * with GPU delegate and CPU fallback (BUILD_PLAN 17.1, T-014).
 */

import type { HandInput } from "./features";

export interface FaceBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface VisionDetectors {
  /** False when the models failed to load and every detector is a no-op. */
  readonly available: boolean;
  detectHands(source: HTMLVideoElement | HTMLCanvasElement, tsMs: number): HandInput[];
  detectFaces(source: HTMLVideoElement | HTMLCanvasElement, tsMs: number): FaceBox[];
  close(): void;
}

export const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const HAND_MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

function noopDetectors(): VisionDetectors {
  return { available: false, detectHands: () => [], detectFaces: () => [], close: () => undefined };
}

function mapHandResults(result: {
  landmarks?: Array<Array<{ x: number; y: number; z?: number }>>;
  handedness?: Array<Array<{ categoryName?: string }>>;
}): HandInput[] {
  const out: HandInput[] = [];
  const list = result.landmarks ?? [];
  for (let i = 0; i < list.length; i++) {
    const lm = list[i];
    if (!lm || lm.length < 21) continue;
    const rawSide = result.handedness?.[i]?.[0]?.categoryName;
    const handedness: "Left" | "Right" = rawSide === "Left" ? "Left" : "Right";
    out.push({
      handedness,
      landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 })),
    });
  }
  return out;
}

function mapFaceResults(
  result: { detections?: Array<{ boundingBox?: { originX: number; originY: number; width: number; height: number } }> },
  srcW: number,
  srcH: number,
): FaceBox[] {
  if (srcW <= 0 || srcH <= 0) return [];
  const out: FaceBox[] = [];
  for (const det of result.detections ?? []) {
    const b = det.boundingBox;
    if (!b) continue;
    out.push({
      x: b.originX / srcW,
      y: b.originY / srcH,
      width: b.width / srcW,
      height: b.height / srcH,
    });
  }
  return out;
}

export async function loadVisionDetectors(): Promise<VisionDetectors> {
  if (typeof window === "undefined") return noopDetectors();
  try {
    const mp = await import("@mediapipe/tasks-vision");
    const vision = await mp.FilesetResolver.forVisionTasks(WASM_CDN);
    const makeHand = (delegate: "GPU" | "CPU") =>
      mp.HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: HAND_MODEL, delegate },
        runningMode: "VIDEO",
        numHands: 2,
      });
    const makeFace = (delegate: "GPU" | "CPU") =>
      mp.FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate },
        runningMode: "VIDEO",
      });
    const hand = await makeHand("GPU").catch(() => makeHand("CPU"));
    const face = await makeFace("GPU").catch(() => makeFace("CPU"));
    return {
      available: true,
      detectHands(source, tsMs) {
        return mapHandResults(hand.detectForVideo(source, tsMs));
      },
      detectFaces(source, tsMs) {
        const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
        const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
        return mapFaceResults(face.detectForVideo(source, tsMs), w, h);
      },
      close() {
        hand.close();
        face.close();
      },
    };
  } catch {
    return noopDetectors();
  }
}
