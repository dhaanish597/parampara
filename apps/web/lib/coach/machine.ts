/**
 * Pure Coach state machine integrating two-key step verification,
 * event batching, and Live / scripted fallback transitions
 * (BUILD_PLAN 16.7, 18.1-18.3, T-015).
 */

import type {
  EdgeEvent,
  SkillGraph,
  Step,
  StepEvent,
  VerifierVerdict,
} from "@parampara/contracts";
import { createTwoKeyTracker, type StepAssurance } from "./twoKey";
import {
  formatEdgeRiskMessage,
  formatOrderViolationMessage,
  formatStepNotVerifiedMessage,
  formatStepVerifiedMessage,
  type CoachMode,
} from "../live/tools";

export type CoachPhase =
  | "INIT"
  | "PERMISSIONS"
  | "CALIBRATE"
  | "CONNECTING"
  | "COACHING"
  | "RECONNECTING"
  | "SCRIPTED_FALLBACK"
  | "COMPLETE"
  | "SUMMARY"
  | "ABORTED";

export type ChipStatus = "waiting" | "pass" | "fail" | "unavailable";

export interface CoachSnapshot {
  readonly phase: CoachPhase;
  readonly coachMode: "live" | "scripted";
  readonly currentStepIndex: number;
  readonly currentStep: Step | null;
  readonly verifiedSteps: readonly string[];
  readonly assuranceByStep: Readonly<Record<string, StepAssurance>>;
  readonly phoneCheck: ChipStatus;
  readonly aiCheck: ChipStatus;
  readonly latestVerdict: VerifierVerdict | null;
  readonly manualConfirmAllowed: boolean;
  readonly verifyInFlight: boolean;
}

export interface CoachAction {
  readonly shouldVerifyStepId?: string;
  readonly liveMessage?: string;
  readonly completedAll?: boolean;
}

export interface CoachMachine {
  getSnapshot(): CoachSnapshot;
  setPhase(phase: CoachPhase): void;
  enterScriptedFallback(): void;
  handleEdgeEvent(event: EdgeEvent): CoachAction;
  markVerifyStarted(stepId: string, nowMs: number): void;
  handleVerdict(stepId: string, frameTMs: number, verdict: VerifierVerdict): CoachAction;
  confirmStepManually(stepId: string, tMs: number): CoachAction;
  recordHint(stepId: string, level: 1 | 2 | 3, tMs: number): void;
  recordRisk(stepId: string, description: string, tMs: number, hazardId?: string): void;
  recordQuestion(question: string, tMs: number, tipId?: string): void;
  drainEvents(): StepEvent[];
}

interface MachineInternal {
  phase: CoachPhase;
  coachMode: "live" | "scripted";
  stepIndex: number;
  verified: string[];
  assurance: Record<string, StepAssurance>;
  phoneCheck: ChipStatus;
  aiCheck: ChipStatus;
  latestVerdict: VerifierVerdict | null;
  queue: StepEvent[];
}

function advanceStep(
  st: MachineInternal,
  steps: readonly Step[],
  tracker: ReturnType<typeof createTwoKeyTracker>,
  stepId: string,
  assurance: StepAssurance,
): CoachAction {
  if (!st.verified.includes(stepId)) st.verified.push(stepId);
  st.assurance[stepId] = assurance;
  const nextIdx = st.stepIndex + 1;
  if (nextIdx >= steps.length) {
    st.phase = "COMPLETE";
    tracker.setCurrentStep(null);
    return { liveMessage: formatStepVerifiedMessage(stepId, null), completedAll: true };
  }
  st.stepIndex = nextIdx;
  st.phoneCheck = "waiting";
  st.aiCheck = "waiting";
  st.latestVerdict = null;
  const next = steps[nextIdx]!;
  tracker.setCurrentStep(next.id);
  return { liveMessage: formatStepVerifiedMessage(stepId, { id: next.id, title_hi: next.title.hi }) };
}

function pushEvent(
  st: MachineInternal,
  sessionId: string,
  type: StepEvent["type"],
  stepId: string | null,
  tMs: number,
  payload: Record<string, unknown>,
): void {
  st.queue.push({ session_id: sessionId, step_id: stepId, type, t_ms: Math.max(0, Math.round(tMs)), payload });
}

function resolveName(graph: SkillGraph, partId?: string, zoneId?: string): { part: string; zone: string } {
  const part = graph.parts.find((p) => p.id === partId)?.name.en ?? partId ?? "part";
  const zone = graph.zones.find((z) => z.id === zoneId)?.name.en ?? zoneId ?? "zone";
  return { part, zone };
}

export function createCoachMachine(
  sessionId: string,
  graph: SkillGraph,
  mode: CoachMode,
): CoachMachine {
  void mode;
  const steps = [...graph.steps].sort((a, b) => a.order - b.order);
  const tracker = createTwoKeyTracker();
  tracker.setCurrentStep(steps[0]?.id ?? null);
  const st: MachineInternal = {
    phase: "INIT", coachMode: "live", stepIndex: 0, verified: [], assurance: {},
    phoneCheck: "waiting", aiCheck: "waiting", latestVerdict: null, queue: [],
  };
  const currentStep = () => (st.stepIndex < steps.length ? steps[st.stepIndex]! : null);

  return {
    getSnapshot() {
      const cur = currentStep();
      return {
        phase: st.phase, coachMode: st.coachMode, currentStepIndex: st.stepIndex,
        currentStep: cur, verifiedSteps: [...st.verified], assuranceByStep: { ...st.assurance },
        phoneCheck: st.phoneCheck, aiCheck: st.aiCheck, latestVerdict: st.latestVerdict,
        manualConfirmAllowed: cur ? tracker.isManualConfirmAllowed(cur.id) : false,
        verifyInFlight: cur ? tracker.isVerifyInFlight(cur.id) : false,
      };
    },
    setPhase(phase) {
      st.phase = phase;
      if (phase === "COACHING" && currentStep()) {
        pushEvent(st, sessionId, "started", currentStep()!.id, 0, {});
      }
    },
    enterScriptedFallback() {
      st.coachMode = "scripted";
      st.phase = "SCRIPTED_FALLBACK";
    },
    handleEdgeEvent(event) {
      if (event.kind === "edge_key" && event.step_id) {
        st.phoneCheck = "pass";
        pushEvent(st, sessionId, "edge_key", event.step_id, event.t_ms, event.detail ?? {});
        const res = tracker.recordEdgeKey(event);
        if (res.completed && res.assurance) return advanceStep(st, steps, tracker, event.step_id, res.assurance);
        return tracker.isVerifyInFlight(event.step_id, event.t_ms) ? {} : { shouldVerifyStepId: event.step_id };
      }
      if (event.kind === "risk") {
        const names = resolveName(graph, event.part_id, event.zone_id);
        pushEvent(st, sessionId, "risk", event.step_id, event.t_ms, { severity: "critical", rule_id: event.rule_or_check_id });
        return { liveMessage: formatEdgeRiskMessage(names.part, names.zone) };
      }
      if (event.kind === "order_violation") {
        const names = resolveName(graph, event.part_id, event.zone_id);
        pushEvent(st, sessionId, "risk", event.step_id, event.t_ms, { severity: "major", kind: "order_violation" });
        return { liveMessage: formatOrderViolationMessage(names.part, currentStep()?.id ?? "s1") };
      }
      return {};
    },
    markVerifyStarted: (stepId, nowMs) => tracker.markVerifyInFlight(stepId, nowMs),
    handleVerdict(stepId, frameTMs, verdict) {
      st.latestVerdict = verdict;
      st.aiCheck = verdict.status === "pass" ? "pass" : verdict.status === "unavailable" ? "unavailable" : "fail";
      const res = tracker.recordVerdict(stepId, frameTMs, verdict);
      if (res.completed && res.assurance) return advanceStep(st, steps, tracker, stepId, res.assurance);
      if (verdict.status !== "pass") return { liveMessage: formatStepNotVerifiedMessage(stepId, verdict.coach_hint_hi) };
      return {};
    },
    confirmStepManually(stepId, tMs) {
      const res = tracker.confirmManually(stepId);
      if (!res.completed || !res.assurance) return {};
      pushEvent(st, sessionId, "completed", stepId, tMs, { assurance: "manual" });
      return advanceStep(st, steps, tracker, stepId, res.assurance);
    },
    recordHint: (stepId, level, tMs) => pushEvent(st, sessionId, "hint", stepId, tMs, { level }),
    recordRisk: (stepId, description, tMs, hazardId) =>
      pushEvent(st, sessionId, "risk", stepId, tMs, { severity: "major", description, error_id: hazardId ?? null }),
    recordQuestion: (question, tMs, tipId) =>
      pushEvent(st, sessionId, "question", currentStep()?.id ?? null, tMs, { question, tip_id: tipId ?? null }),
    drainEvents: () => st.queue.splice(0),
  };
}
