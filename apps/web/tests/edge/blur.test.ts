import { describe, expect, it, vi } from "vitest";

import { drawBlurredFrame, expandFaceBox } from "@/lib/edge/blur";
import { pickRecorderMimeType } from "@/lib/edge/recorder";

describe("blur and recorder", () => {
  it("expands face box by 20% and clamps to frame bounds", () => {
    const r = expandFaceBox({ x: 10, y: 10, width: 100, height: 100 }, 640, 480);
    expect(r).toEqual({ x: 0, y: 0, width: 130, height: 130 });
  });

  it("applies clip and blur filter for every detected face", () => {
    const ctx = {
      filter: "none",
      fillStyle: "",
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const src = {} as CanvasImageSource;
    drawBlurredFrame(ctx, src, [{ x: 100, y: 80, width: 50, height: 50 }], 640, 480);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(ctx.clip).toHaveBeenCalledTimes(1);
    expect(ctx.rect).toHaveBeenCalledWith(90, 70, 70, 70);
  });

  it("picks VP9 webm on Chrome and falls back to mp4 on Safari", () => {
    expect(pickRecorderMimeType((m) => m === "video/webm;codecs=vp9,opus")).toBe(
      "video/webm;codecs=vp9,opus",
    );
    expect(pickRecorderMimeType((m) => m === "video/mp4")).toBe("video/mp4");
  });
});
