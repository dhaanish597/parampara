/**
 * Browser edge vision loop (BUILD_PLAN 17.1 & 17.4, T-014).
 * Runs at target 15 fps, extracts colour/zone/hand features, evaluates pure
 * rules, lowers MediaPipe input width if fps < 10, and tracks median edge_fps.
 */

import type { Calibration, EdgeEvent, SkillGraph } from "@parampara/contracts";
import type { FrameBuffer } from "./colour";
import { extractFrameFeatures, type FrameFeatures, type HandInput } from "./features";
import { createRuleEngine, type RuleEngine } from "./rules";

export interface EdgeEngineStats {
  readonly fps: number;
  readonly medianFps: number | null;
  readonly handsDetected: number;
  readonly inputWidth: number;
}

export interface EdgeEngineOptions {
  readonly graph: SkillGraph;
  readonly calibration: Calibration;
  readonly getStepState: () => { currentStepId: string; verifiedSteps: readonly string[] };
  readonly readFrame: (width: number, height: number) => FrameBuffer | null;
  readonly detectHands: (tsMs: number, inputWidth: number) => HandInput[];
  readonly onEvent: (event: EdgeEvent) => void;
  readonly onStats?: (stats: EdgeEngineStats) => void;
  readonly targetFps?: number;
}

export interface EdgeEngineHandle {
  tick(tMs: number): EdgeEvent[];
  start(): void;
  stop(): void;
  rearmStep(stepId: string): void;
  getMedianFps(): number | null;
}

interface LoopState {
  prevFeat: FrameFeatures | undefined;
  lastTickMs: number | null;
  inputWidth: number;
  timerId: ReturnType<typeof setInterval> | null;
  fpsSamples: number[];
}

function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const v = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round(v * 10) / 10;
}

function runTick(opts: EdgeEngineOptions, rules: RuleEngine, st: LoopState, tMs: number): EdgeEvent[] {
  const frame = opts.readFrame(320, 180);
  if (!frame) return [];
  const hands = opts.detectHands(tMs, st.inputWidth);
  const feat = extractFrameFeatures({
    t_ms: tMs,
    frame,
    hands,
    calibration: opts.calibration,
    prev: st.prevFeat,
  });
  st.prevFeat = feat;
  if (st.lastTickMs !== null && tMs > st.lastTickMs) {
    const fps = 1000 / (tMs - st.lastTickMs);
    st.fpsSamples.push(fps);
    if (st.fpsSamples.length > 120) st.fpsSamples.shift();
    if (st.fpsSamples.length >= 10 && (computeMedian(st.fpsSamples) ?? 15) < 10) st.inputWidth = 480;
    opts.onStats?.({
      fps: Math.round(fps * 10) / 10,
      medianFps: computeMedian(st.fpsSamples),
      handsDetected: hands.length,
      inputWidth: st.inputWidth,
    });
  }
  st.lastTickMs = tMs;
  const { currentStepId, verifiedSteps } = opts.getStepState();
  const events = rules.step(feat, currentStepId, verifiedSteps);
  for (const ev of events) opts.onEvent(ev);
  return events;
}

export function createEdgeEngine(opts: EdgeEngineOptions): EdgeEngineHandle {
  const rules = createRuleEngine(opts.graph, opts.calibration);
  const minIntervalMs = 1000 / (opts.targetFps ?? 15);
  const st: LoopState = { prevFeat: undefined, lastTickMs: null, inputWidth: 640, timerId: null, fpsSamples: [] };
  const tick = (tMs: number) => runTick(opts, rules, st, tMs);
  return {
    tick,
    start() {
      if (st.timerId !== null) return;
      const t0 = performance.now();
      st.timerId = setInterval(() => tick(Math.round(performance.now() - t0)), Math.max(16, Math.round(minIntervalMs)));
    },
    stop() {
      if (st.timerId !== null) {
        clearInterval(st.timerId);
        st.timerId = null;
      }
    },
    rearmStep: (stepId) => rules.rearmStep(stepId),
    getMedianFps: () => computeMedian(st.fpsSamples),
  };
}
