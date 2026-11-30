/**
 * Pure PCM helpers for mic capture: downsample, float to PCM16, base64
 * (BUILD_PLAN 16.6). No browser APIs so it can be unit tested.
 */

export const LIVE_INPUT_RATE_HZ = 16000;

/** Linear-interpolation downsample from `fromRate` to `toRate`. Upsampling is not supported. */
export function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate >= fromRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.floor(input.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = (input[i0] ?? 0) * (1 - frac) + (input[i1] ?? 0) * frac;
  }
  return out;
}

/** Clamp float samples in [-1, 1] to little-endian signed 16-bit. */
export function floatToPcm16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i] ?? 0));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/** Base64 of the Int16 samples as little-endian bytes. */
export function pcm16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] ?? 0;
    bytes[i * 2] = v & 0xff;
    bytes[i * 2 + 1] = (v >> 8) & 0xff;
  }
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/** Full chain: context-rate float frames to a base64 PCM16 chunk at 16 kHz. */
export function encodeMicChunk(input: Float32Array, contextRate: number): string {
  return pcm16ToBase64(floatToPcm16(downsample(input, contextRate, LIVE_INPUT_RATE_HZ)));
}
