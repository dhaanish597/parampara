import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ProofOfSkillCredential } from "@parampara/contracts";

import { tamperCleanRuns, verifyCredential } from "../../lib/vc/verify";

interface VcVector {
  name: string;
  publicKeyMultibase: string;
  vc: ProofOfSkillCredential;
  expected_valid: boolean;
}

const VECTORS_PATH = path.resolve(
  process.cwd(),
  "../../contracts/fixtures/vectors/vc-vectors.json",
);

describe("in-browser eddsa-jcs-2022 VC verification (BUILD_PLAN 20.2, T-033)", () => {
  const vectors = JSON.parse(fs.readFileSync(VECTORS_PATH, "utf-8")) as VcVector[];

  it("matches every shared test vector in contracts/fixtures/vectors/vc-vectors.json", async () => {
    expect(vectors.length).toBeGreaterThanOrEqual(3);
    for (const vec of vectors) {
      const ok = await verifyCredential(
        vec.vc as unknown as Record<string, unknown>,
        vec.publicKeyMultibase,
      );
      expect(ok, vec.name).toBe(vec.expected_valid);
    }
  });

  it("fails verification after tamperCleanRuns mutates clean_runs by +1", async () => {
    const valid = vectors.find((v) => v.expected_valid)!;
    const tampered = tamperCleanRuns(valid.vc);
    expect(
      await verifyCredential(tampered as unknown as Record<string, unknown>, valid.publicKeyMultibase),
    ).toBe(false);
  });
});
