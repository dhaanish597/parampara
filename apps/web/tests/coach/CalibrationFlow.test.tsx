// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SkillGraph } from "@parampara/contracts";

import { CalibrationFlow } from "../../components/coach/CalibrationFlow";
import type { FrameBuffer } from "../../lib/edge/colour";
import { I18nProvider } from "../../lib/i18n/I18nProvider";

afterEach(cleanup);

const GRAPH: SkillGraph = {
  schema_version: "1.0",
  title: { en: "Wiring", hi: "वायरिंग" },
  summary: { en: "Wire bench", hi: "बेंच वायरिंग" },
  domain: "electrical",
  parts: [
    { id: "wire_phase", name: { en: "Phase", hi: "फेज़" }, role: "phase", colour_hint: "red" },
    { id: "wire_earth", name: { en: "Earth", hi: "अर्थ" }, role: "earth", colour_hint: "green" },
  ],
  zones: [
    { id: "zone_PE", name: { en: "PE", hi: "PE" }, calibration_prompt: { en: "Tap PE", hi: "PE टैप करें" } },
  ],
  steps: [
    {
      id: "s1", order: 1, title: { en: "S1", hi: "कदम 1" }, instruction: { en: "I1", hi: "क1" },
      source_segment: { start_ms: 0, end_ms: 5000 },
      success_predicates: [{ id: "p1", kind: "object_state", description: "D1" }],
      edge_checks: [{ id: "e1", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [], expected_duration_s: 20, critical: false,
    },
    {
      id: "s2", order: 2, title: { en: "S2", hi: "कदम 2" }, instruction: { en: "I2", hi: "क2" },
      source_segment: { start_ms: 5000, end_ms: 10000 },
      success_predicates: [{ id: "p2", kind: "object_state", description: "D2" }],
      edge_checks: [{ id: "e2", kind: "hands_settled", min_dwell_ms: 500 }],
      common_errors: [], tips: [], expected_duration_s: 20, critical: false,
    },
  ],
  hazards: [],
  credential_policy: {
    profile: "demo", min_consecutive_clean_runs: 1, mastery_threshold: 0.5,
    require_exam_mode: false, require_cosign: true,
  },
};

function solidBuf(r: number, g: number, b: number): FrameBuffer {
  const data = new Uint8ClampedArray(20 * 20 * 4);
  for (let i = 0; i < 400; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  return { width: 20, height: 20, data };
}

describe("CalibrationFlow", () => {
  it("completes zone tap and distinct parts, and blocks overlapping colours", () => {
    window.localStorage.setItem("parampara.locale", "hi");
    const samples = [solidBuf(220, 20, 20), solidBuf(220, 20, 20), solidBuf(220, 20, 20), solidBuf(20, 200, 40)];
    let idx = 0;
    const onComplete = vi.fn();
    render(
      <I18nProvider>
        <CalibrationFlow graph={GRAPH} sampleCenterPatch={() => samples[idx++] ?? null} onComplete={onComplete} />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "यह जगह पक्की करें" }));
    fireEvent.click(screen.getByRole("button", { name: "रंग सेव करें" }));
    fireEvent.click(screen.getByRole("button", { name: "रंग सेव करें" }));
    expect(screen.getByRole("alert").textContent).toContain("एक जैसे");
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "रंग सेव करें" }));
    fireEvent.click(screen.getByRole("button", { name: "रंग सेव करें" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0]?.[0].parts).toHaveLength(2);
  });
});
