import { describe, expect, it } from "vitest";

import { downsample, encodeMicChunk, floatToPcm16, pcm16ToBase64 } from "@/lib/live/pcm";

describe("pcm helpers", () => {
  it("downsamples 48k to 16k by a factor of three", () => {
    const input = new Float32Array(480).fill(0.5);
    expect(downsample(input, 48000, 16000)).toHaveLength(160);
  });

  it("returns input unchanged when rate is already low enough", () => {
    const input = new Float32Array([0.1, 0.2]);
    expect(downsample(input, 16000, 16000)).toBe(input);
  });

  it("converts and clamps floats to PCM16", () => {
    const out = floatToPcm16(new Float32Array([0, 1, -1, 2, -2]));
    expect(Array.from(out)).toEqual([0, 32767, -32768, 32767, -32768]);
  });

  it("encodes little-endian bytes to base64", () => {
    expect(pcm16ToBase64(new Int16Array([1, -1]))).toBe(btoa("\x01\x00\xff\xff"));
  });

  it("encodes a full chunk at 16 kHz", () => {
    const b64 = encodeMicChunk(new Float32Array(480).fill(0), 48000);
    expect(atob(b64)).toHaveLength(160 * 2);
  });
});
