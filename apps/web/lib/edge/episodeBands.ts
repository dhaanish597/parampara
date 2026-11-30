/** Pure derivation of timeline marks (steps, errors, corrections) from step events. */

export interface EpisodeSegment {
  readonly step_id: string | null;
  readonly type: string;
  readonly t_ms: number;
}

export interface EpisodeBands {
  readonly steps: ReadonlyArray<{ stepId: string; startMs: number; endMs: number }>;
  readonly errors: readonly number[];
  readonly corrections: readonly number[];
}

const ERROR_TYPES = new Set(["risk", "failed"]);
const FIX_TYPES = new Set(["completed", "edge_key", "vlm_key"]);

export function deriveBands(segments: readonly EpisodeSegment[]): EpisodeBands {
  const starts = new Map<string, number>();
  const failedSteps = new Set<string>();
  const steps: Array<{ stepId: string; startMs: number; endMs: number }> = [];
  const errors: number[] = [];
  const corrections: number[] = [];
  for (const seg of segments) {
    const id = seg.step_id;
    if (seg.type === "started" && id) starts.set(id, seg.t_ms);
    if (ERROR_TYPES.has(seg.type)) {
      errors.push(seg.t_ms);
      if (id) failedSteps.add(id);
    }
    if (FIX_TYPES.has(seg.type) && id && failedSteps.has(id)) {
      corrections.push(seg.t_ms);
      failedSteps.delete(id);
    }
    if (seg.type === "completed" && id && starts.has(id)) {
      steps.push({ stepId: id, startMs: starts.get(id) ?? 0, endMs: seg.t_ms });
    }
  }
  return { steps, errors, corrections };
}
