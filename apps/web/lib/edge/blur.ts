/**
 * On-device face blur before recording (BUILD_PLAN 17.1 & 27, T-025).
 * Unblurred video never leaves the phone.
 */

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Expand a face bounding box by padRatio (default 20%) and clamp to frame bounds. */
export function expandFaceBox(
  box: FaceBox,
  frameW: number,
  frameH: number,
  padRatio = 0.2,
): PixelRect {
  const padX = box.width * padRatio;
  const padY = box.height * padRatio;
  const x0 = Math.max(0, Math.floor(box.x - padX));
  const y0 = Math.max(0, Math.floor(box.y - padY));
  const x1 = Math.min(frameW, Math.ceil(box.x + box.width + padX));
  const y1 = Math.min(frameH, Math.ceil(box.y + box.height + padY));
  return {
    x: x0,
    y: y0,
    width: Math.max(0, x1 - x0),
    height: Math.max(0, y1 - y0),
  };
}

/** Draw the video frame onto the recording canvas and blur every detected face. */
export function drawBlurredFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  faces: readonly FaceBox[],
  frameW: number,
  frameH: number,
): void {
  ctx.drawImage(source, 0, 0, frameW, frameH);
  for (const face of faces) {
    const r = expandFaceBox(face, frameW, frameH, 0.2);
    if (r.width === 0 || r.height === 0) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.width, r.height);
    ctx.clip();
    if (typeof ctx.filter === "string") {
      ctx.filter = "blur(18px)";
      ctx.drawImage(source, 0, 0, frameW, frameH);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = "#1f2937";
      ctx.fillRect(r.x, r.y, r.width, r.height);
    }
    ctx.restore();
  }
}
