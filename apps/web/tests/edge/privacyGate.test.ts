import { describe, expect, it } from "vitest";

import { scanFacesForUpload } from "@/lib/edge/privacyGate";

const FACE = { x: 0.4, y: 0.1, width: 0.2, height: 0.2 };

describe("scanFacesForUpload (BUILD_PLAN 17.1 and 27)", () => {
  it("fails closed when the detector has not loaded", () => {
    expect(scanFacesForUpload(null, {}, 1)).toEqual({ ok: false, reason: "not_ready" });
  });

  it("fails closed when the face model is unavailable", () => {
    const det = { available: false, detectFaces: () => [] };
    expect(scanFacesForUpload(det, {}, 1)).toEqual({ ok: false, reason: "not_ready" });
  });

  it("fails closed when detection throws", () => {
    const det = { available: true, detectFaces: () => { throw new Error("boom"); } };
    expect(scanFacesForUpload(det, {}, 1)).toEqual({ ok: false, reason: "error" });
  });

  it("returns the detected faces when the detector is ready", () => {
    const det = { available: true, detectFaces: () => [FACE] };
    expect(scanFacesForUpload(det, {}, 1)).toEqual({ ok: true, faces: [FACE] });
  });
});
