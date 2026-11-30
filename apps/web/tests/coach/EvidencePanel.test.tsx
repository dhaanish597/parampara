// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VerifierVerdict } from "@parampara/contracts";

import { EvidencePanel } from "../../components/coach/EvidencePanel";
import { I18nProvider } from "../../lib/i18n/I18nProvider";

afterEach(cleanup);

const VERDICT: VerifierVerdict = {
  status: "fail",
  confidence: 0.85,
  predicate_results: [{ predicate_id: "p1", pass: false, evidence: "Wire not fully seated" }],
  visible_issues: ["wire loose"],
  coach_hint_hi: "तार अंदर तक डालें।",
  frame_sha256: "b".repeat(64),
  model: "gemini-3.5-flash",
  latency_ms: 1100,
};

describe("EvidencePanel", () => {
  it("expands predicate results and triggers manual confirm when allowed", () => {
    window.localStorage.setItem("parampara.locale", "hi");
    const onManual = vi.fn();
    render(
      <I18nProvider>
        <EvidencePanel
          phoneCheck="pass"
          aiCheck="fail"
          verdict={VERDICT}
          manualConfirmAllowed={true}
          onManualConfirm={onManual}
        />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /AI जाँच/ }));
    expect(screen.getByText("Wire not fully seated")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "मैन्युअल पक्का करें" }));
    expect(onManual).toHaveBeenCalledTimes(1);
  });
});
