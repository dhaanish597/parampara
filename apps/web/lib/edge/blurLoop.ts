/**
 * Preview/record render loop that blurs detected faces on the device before
 * any frame reaches the recorder (BUILD_PLAN 17.1 and 27).
 * Detection runs every DETECT_EVERY_N_FRAMES frames; boxes are reused between runs.
 */
import { drawBlurredFrame, type FaceBox } from "./blur";
import type { VisionDetectors } from "./mediapipe";

export const DETECT_EVERY_N_FRAMES = 3;

/** Scale normalised (0 to 1) face boxes to canvas pixels. */
export function toPixelBoxes(faces: readonly FaceBox[], w: number, h: number): FaceBox[] {
  return faces.map((f) => ({ x: f.x * w, y: f.y * h, width: f.width * w, height: f.height * h }));
}

export interface BlurLoopHandle {
  stop(): void;
}

export function startBlurLoop(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  detectors: VisionDetectors,
): BlurLoopHandle {
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let frame = 0;
  let boxes: FaceBox[] = [];
  const tick = () => {
    if (ctx && video.readyState >= 2) {
      if (frame % DETECT_EVERY_N_FRAMES === 0) {
        try {
          boxes = toPixelBoxes(detectors.detectFaces(video, performance.now()), canvas.width, canvas.height);
        } catch {
          // keep the previous boxes; a transient detector error must not drop the blur
        }
      }
      frame += 1;
      drawBlurredFrame(ctx, video, boxes, canvas.width, canvas.height);
    }
    raf = requestAnimationFrame(tick);
  };
  tick();
  return { stop: () => cancelAnimationFrame(raf) };
}
