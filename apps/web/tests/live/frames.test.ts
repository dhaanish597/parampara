// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { captureLetterboxedJpegBase64, captureVerifyFrameBase64 } from "@/lib/live/frames";

function fakeCanvas() {
  const ctx = {
    filter: "none", fillStyle: "", drawImage: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(),
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: () => "data:image/jpeg;base64,QUJD" };
  return { canvas, ctx };
}

function fakeVideo(w: number, h: number): HTMLVideoElement {
  return { videoWidth: w, videoHeight: h } as HTMLVideoElement;
}

afterEach(() => vi.restoreAllMocks());

describe("frames leaving the device are face-blurred", () => {
  it("blurs a face in the Live letterboxed frame", () => {
    const { canvas, ctx } = fakeCanvas();
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLElement);
    const face = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
    expect(captureLetterboxedJpegBase64(fakeVideo(1600, 800), [face], 800)).toBe("QUJD");
    expect(ctx.translate).toHaveBeenCalledWith(0, 200);
    // 800x400 drawn area: face 200..600 x 100..300, padded 20%
    expect(ctx.rect).toHaveBeenCalledWith(120, 60, 560, 280);
    expect(ctx.filter).toBe("none");
  });

  it("blurs a face in the verifier frame", () => {
    const { canvas, ctx } = fakeCanvas();
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLElement);
    const face = { x: 0.5, y: 0.5, width: 0.1, height: 0.1 };
    expect(captureVerifyFrameBase64(fakeVideo(1000, 500), [face])).toBe("QUJD");
    expect(ctx.rect).toHaveBeenCalledWith(480, 240, 140, 70);
  });

  it("draws no blur region when no face is present", () => {
    const { canvas, ctx } = fakeCanvas();
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLElement);
    captureVerifyFrameBase64(fakeVideo(640, 480), []);
    expect(ctx.rect).not.toHaveBeenCalled();
  });
});
