import { describe, expect, it, vi } from "vitest";
import type { SkillGraph, VerifierVerdict } from "@parampara/contracts";
import { createCoachMachine } from "../../lib/coach/machine";
import { handleCoachToolCall } from "../../lib/live/tools";

const GRAPH: SkillGraph = {
  schema_version: "1.0",
  title: { en: "Wiring", hi: "वायरिंग" },
  summary: { en: "Wire bench", hi: "बेंच" },
  domain: "electrical",
  parts: [{ id: "wire_phase", name: { en: "Phase wire", hi: "लाल तार" }, role: "phase", colour_hint: "red" }],
  zones: [{ id: "zone_N", name: { en: "N terminal", hi: "N" }, calibration_prompt: { en: "Tap N", hi: "N" } }],
  steps: [
    {
      id: "s1", order: 1, title: { en: "Earth", hi: "अर्थ" }, instruction: { en: "Green in PE", hi: "हरा PE में" },
      source_segment: { start_ms: 0, end_ms: 5000 },
      success_predicates: [{ id: "p1", kind: "object_state", description: "Done" }],
      edge_checks: [{ id: "e1", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [{ id: "t1", source: "narration", text: { en: "Tight", hi: "कसकर" } }],
      expected_duration_s: 20, critical: false,
    },
    {
      id: "s2", order: 2, title: { en: "Phase", hi: "फेज़" }, instruction: { en: "Red in L", hi: "लाल L में" },
      source_segment: { start_ms: 5000, end_ms: 10000 },
      success_predicates: [{ id: "p2", kind: "object_state", description: "Done 2" }],
      edge_checks: [{ id: "e2", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [], expected_duration_s: 20, critical: true,
    },
  ],
  hazards: [],
  credential_policy: {
    profile: "demo", min_consecutive_clean_runs: 1, mastery_threshold: 0.5,
    require_exam_mode: false, require_cosign: true,
  },
};

function verdict(status: VerifierVerdict["status"], conf = 0.9): VerifierVerdict {
  return {
    status, confidence: conf, predicate_results: [], visible_issues: [],
    coach_hint_hi: "ठीक से दिखाएँ", frame_sha256: "a".repeat(64), model: "gemini-3.5-flash", latency_ms: 900,
  };
}

describe("coach machine and local tool router (BUILD_PLAN 16.5 & 16.7)", () => {
  it("answers all 5 coach tools locally with correct scheduling", () => {
    const req = vi.fn();
    const risk = vi.fn();
    const hint = vi.fn();
    const q = vi.fn();
    const ctx = {
      graph: GRAPH, mode: "full" as const, currentStepId: "s1", verifiedSteps: [],
      onRequestStepCheck: req, onRaiseRisk: risk, onGiveHint: hint, onLogQuestion: q,
    };
    expect(handleCoachToolCall("get_current_step", {}, ctx).response).toMatchObject({ step_id: "s1", mode: "full" });
    expect(handleCoachToolCall("request_step_check", { step_id: "s1", observation: "ok" }, ctx).scheduling).toBe("WHEN_IDLE");
    expect(handleCoachToolCall("raise_risk", { step_id: "s1", description: "bad" }, ctx).scheduling).toBe("SILENT");
    expect(handleCoachToolCall("give_hint", { step_id: "s1", level: 3 }, ctx).response).toMatchObject({ text_hi: "कसकर" });
    expect(handleCoachToolCall("log_question", { question: "why?" }, ctx).scheduling).toBe("SILENT");
    expect(req).toHaveBeenCalledTimes(1);
    expect(risk).toHaveBeenCalledTimes(1);
    expect(hint).toHaveBeenCalledTimes(1);
    expect(q).toHaveBeenCalledTimes(1);
  });

  it("advances only on two keys, emits [SYSTEM]/[EDGE], and supports scripted fallback", () => {
    const m = createCoachMachine("00000000-0000-4000-8000-000000000001", GRAPH, "full");
    m.setPhase("COACHING");
    const riskAct = m.handleEdgeEvent({ kind: "risk", step_id: "s1", rule_or_check_id: "h1", part_id: "wire_phase", zone_id: "zone_N", t_ms: 500 });
    expect(riskAct.liveMessage).toContain("[EDGE]");
    const edgeAct = m.handleEdgeEvent({ kind: "edge_key", step_id: "s1", rule_or_check_id: "e1", t_ms: 1000 });
    expect(edgeAct.shouldVerifyStepId).toBe("s1");
    const done1 = m.handleVerdict("s1", 1500, verdict("pass", 0.9));
    expect(done1.liveMessage).toContain("[SYSTEM] Step s1 verified");
    expect(m.getSnapshot().currentStep?.id).toBe("s2");
    m.enterScriptedFallback();
    expect(m.getSnapshot().coachMode).toBe("scripted");
    expect(m.drainEvents().length).toBeGreaterThanOrEqual(3);
  });
});
