import { describe, expect, it, vi } from "vitest";
import type { Calibration, EdgeEvent, SkillGraph } from "@parampara/contracts";
import { buildPartProfile } from "../../lib/edge/calibrate";
import type { FrameBuffer } from "../../lib/edge/colour";
import { createEdgeEngine } from "../../lib/edge/engine";

const GRAPH: SkillGraph = {
  schema_version: "1.0",
  title: { en: "Wiring", hi: "वायरिंग" },
  summary: { en: "Wire bench", hi: "बेंच वायरिंग" },
  domain: "electrical",
  parts: [
    { id: "wire_phase", name: { en: "Phase", hi: "फेज़" }, role: "phase", colour_hint: "red" },
  ],
  zones: [
    { id: "zone_N", name: { en: "N", hi: "N" }, calibration_prompt: { en: "Tap N", hi: "N टैप" } },
  ],
  steps: [
    {
      id: "s1", order: 1, title: { en: "Step 1", hi: "कदम 1" }, instruction: { en: "Do 1", hi: "करें 1" },
      source_segment: { start_ms: 0, end_ms: 5000 },
      success_predicates: [{ id: "p1", kind: "object_state", description: "Done 1" }],
      edge_checks: [{ id: "e1", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [], expected_duration_s: 20, critical: false,
    },
    {
      id: "s2", order: 2, title: { en: "Step 2", hi: "कदम 2" }, instruction: { en: "Do 2", hi: "करें 2" },
      source_segment: { start_ms: 5000, end_ms: 10000 },
      success_predicates: [{ id: "p2", kind: "object_state", description: "Done 2" }],
      edge_checks: [{ id: "e2", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [], expected_duration_s: 20, critical: false,
    },
  ],
  hazards: [
    {
      id: "h1", step_id: "s2", description: { en: "Phase near N", hi: "फेज़ N के पास" },
      severity: "critical",
      rule: { kind: "wrong_part_near_zone", part_id: "wire_phase", forbidden_zone_id: "zone_N", radius: 0.08, min_ms: 400 },
      interrupt_text: { en: "Stop!", hi: "रुको! लाल तार N में नहीं जाता।" },
    },
  ],
  credential_policy: {
    profile: "demo", min_consecutive_clean_runs: 1, mastery_threshold: 0.5,
    require_exam_mode: false, require_cosign: true,
  },
};

function redFrame(w: number, h: number): FrameBuffer {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 220;
    data[i * 4 + 1] = 20;
    data[i * 4 + 2] = 20;
    data[i * 4 + 3] = 255;
  }
  return { width: w, height: h, data };
}

describe("createEdgeEngine (BUILD_PLAN 17.1 & 17.4)", () => {
  it("emits risk on phase near N and lowers input width when fps drops below 10", () => {
    const patch = redFrame(20, 20);
    const cal: Calibration = {
      zones: [{ zone_id: "zone_N", x: 0.5, y: 0.5, radius: 0.06 }],
      parts: [buildPartProfile("wire_phase", [patch])],
      frame_w: 320, frame_h: 180, created_at: "2026-11-26T00:00:00Z",
    };
    const lm = Array.from({ length: 21 }, (_, idx) => ({
      x: 0.5 + (idx % 3) * 0.005, y: 0.5, z: 0,
    }));
    const events: EdgeEvent[] = [];
    const onStats = vi.fn();
    const engine = createEdgeEngine({
      graph: GRAPH,
      calibration: cal,
      getStepState: () => ({ currentStepId: "s2", verifiedSteps: ["s1"] }),
      readFrame: (w, h) => redFrame(w, h),
      detectHands: () => [{ handedness: "Right", landmarks: lm }],
      onEvent: (ev) => events.push(ev),
      onStats,
    });
    for (let i = 0; i < 12; i++) engine.tick(i * 150);
    expect(events.some((e) => e.kind === "risk" && e.rule_or_check_id === "h1")).toBe(true);
    expect(engine.getMedianFps()).toBeLessThan(10);
    const lastStats = onStats.mock.calls.at(-1)?.[0];
    expect(lastStats?.inputWidth).toBe(480);
  });
});
