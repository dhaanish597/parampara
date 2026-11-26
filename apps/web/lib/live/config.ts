/**
 * Live API configuration (BUILD_PLAN 8.1, 16.1, 16.6).
 * This is the ONLY TypeScript module allowed to contain the Live model ID.
 */

export const MODEL_LIVE =
  process.env.NEXT_PUBLIC_MODEL_LIVE?.trim() || "gemini-3.8-live";

export const LIVE_COMPRESSION = {
  triggerTokens: 32000,
  slidingWindowTargetTokens: 16000,
} as const;

export const LIVE_FRAME_SIZE = 768;
export const LIVE_FRAME_QUALITY = 0.7;
export const LIVE_FRAME_INTERVAL_MS = 1000;
export const VERIFY_FRAME_WIDTH = 1280;
export const VERIFY_FRAME_QUALITY = 0.85;
export const MAX_LIVE_RECONNECTS = 3;
export const LIVE_FAILURES_FOR_FALLBACK = 2;
export const EVENT_BATCH_INTERVAL_MS = 2000;
