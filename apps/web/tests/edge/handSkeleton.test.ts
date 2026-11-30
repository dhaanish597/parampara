import { describe, expect, it } from "vitest";

import { deriveBands } from "@/lib/edge/episodeBands";
import { demoKeypointFrame } from "@/lib/edge/handSkeleton";

describe("demo keypoints", () => {
  it("is deterministic and has 21 points in range", () => {
    const a = demoKeypointFrame(1234, 90000);
    expect(a).toEqual(demoKeypointFrame(1234, 90000));
    expect(a).toHaveLength(21);
    for (const p of a) {
      expect(p.x).toBeGreaterThan(-0.2);
      expect(p.x).toBeLessThan(1.2);
    }
  });
});

describe("deriveBands", () => {
  it("pairs steps and marks errors then corrections", () => {
    const b = deriveBands([
      { step_id: "s1", type: "started", t_ms: 0 },
      { step_id: "s1", type: "risk", t_ms: 1000 },
      { step_id: "s1", type: "completed", t_ms: 3000 },
    ]);
    expect(b.steps).toEqual([{ stepId: "s1", startMs: 0, endMs: 3000 }]);
    expect(b.errors).toEqual([1000]);
    expect(b.corrections).toEqual([3000]);
  });
});
