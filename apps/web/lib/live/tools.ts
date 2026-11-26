/**
 * Pure local coach tool router and [SYSTEM]/[EDGE] message builders
 * (BUILD_PLAN 16.5, T-015 AC2 & AC3).
 */

import type { SkillGraph } from "@parampara/contracts";

export type CoachMode = "full" | "hint" | "watch" | "exam";
export type ToolScheduling = "SILENT" | "WHEN_IDLE";

export interface CoachToolContext {
  readonly graph: SkillGraph;
  readonly mode: CoachMode;
  readonly currentStepId: string | null;
  readonly verifiedSteps: readonly string[];
  onRequestStepCheck(stepId: string, observation: string): void;
  onRaiseRisk(stepId: string, description: string, hazardId?: string): void;
  onGiveHint(stepId: string, level: 1 | 2 | 3): void;
  onLogQuestion(question: string, tipId?: string): void;
}

export interface CoachToolReply {
  readonly response: Record<string, unknown>;
  readonly scheduling: ToolScheduling;
}

function clampHintLevel(raw: unknown): 1 | 2 | 3 {
  const n = Number(raw);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

function resolveHint(graph: SkillGraph, stepId: string, level: 1 | 2 | 3): Record<string, unknown> {
  const step = graph.steps.find((s) => s.id === stepId);
  if (!step) return { text_hi: "", text_en: "", source: "none" };
  if (level === 1) return { text_hi: step.title.hi, text_en: step.title.en, source: "title" };
  if (level === 2) {
    return { text_hi: step.instruction.hi, text_en: step.instruction.en, source: "instruction" };
  }
  const tip = step.tips[0];
  if (tip) return { text_hi: tip.text.hi, text_en: tip.text.en, source: tip.source };
  return { text_hi: step.instruction.hi, text_en: step.instruction.en, source: "instruction" };
}

export function handleCoachToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: CoachToolContext,
): CoachToolReply {
  if (name === "get_current_step") {
    return {
      scheduling: "WHEN_IDLE",
      response: {
        step_id: ctx.currentStepId,
        mode: ctx.mode,
        verified_steps: [...ctx.verifiedSteps],
      },
    };
  }
  if (name === "request_step_check") {
    const stepId = String(args.step_id ?? ctx.currentStepId ?? "");
    const observation = String(args.observation ?? "");
    if (stepId) ctx.onRequestStepCheck(stepId, observation);
    return { scheduling: "WHEN_IDLE", response: { queued: true } };
  }
  if (name === "raise_risk") {
    const stepId = String(args.step_id ?? ctx.currentStepId ?? "");
    const description = String(args.description ?? "");
    const hazardId = typeof args.hazard_id === "string" ? args.hazard_id : undefined;
    if (stepId) ctx.onRaiseRisk(stepId, description, hazardId);
    return { scheduling: "SILENT", response: { logged: true } };
  }
  if (name === "give_hint") {
    const stepId = String(args.step_id ?? ctx.currentStepId ?? "");
    const level = clampHintLevel(args.level);
    if (stepId) ctx.onGiveHint(stepId, level);
    return { scheduling: "WHEN_IDLE", response: resolveHint(ctx.graph, stepId, level) };
  }
  if (name === "log_question") {
    const question = String(args.question ?? "");
    const tipId = typeof args.tip_id === "string" ? args.tip_id : undefined;
    if (question) ctx.onLogQuestion(question, tipId);
    return { scheduling: "SILENT", response: { logged: true } };
  }
  return { scheduling: "WHEN_IDLE", response: { error: "unknown_tool" } };
}

export function formatStepVerifiedMessage(
  stepId: string,
  nextStep?: { id: string; title_hi: string } | null,
): string {
  if (!nextStep) return "[SYSTEM] All steps verified. Congratulate the trainee in one sentence and stop.";
  return `[SYSTEM] Step ${stepId} verified. Next is ${nextStep.id}: ${nextStep.title_hi}.`;
}

export function formatStepNotVerifiedMessage(stepId: string, coachHintHi: string): string {
  return `[SYSTEM] Step ${stepId} not verified: ${coachHintHi}. Help the trainee fix it.`;
}

export function formatEdgeRiskMessage(partName: string, zoneName: string): string {
  return `[EDGE] The trainee moved ${partName} toward ${zoneName}. You already said Ruko. Explain why in one sentence and say what to do.`;
}

export function formatOrderViolationMessage(partName: string, currentStepId: string): string {
  return `[EDGE] Steps out of order: ${partName} placed before step ${currentStepId} was done.`;
}
