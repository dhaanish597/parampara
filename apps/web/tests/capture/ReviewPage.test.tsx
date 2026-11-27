// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import SkillReviewPage from "@/app/skills/[id]/review/page";
import { I18nProvider } from "@/lib/i18n/I18nProvider";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "50000000-0000-4000-8000-000000000001" }),
}));

vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ api: {} }),
}));

const MOCK_RESULT = {
  reload: vi.fn(),
  state: {
    kind: "ready" as const,
    data: {
      id: "50000000-0000-4000-8000-000000000001",
      skill_id: "30000000-0000-4000-8000-000000000001",
      source_clip_id: "60000000-0000-4000-8000-000000000001",
      status: "awaiting_review",
      revision: 1,
      lint_issues: [{ path: "steps[0]", code: "step_without_edge_check", message: "Missing edge check" }],
      critic_issues: [],
      draft_graph: {
        schema_version: "1.0",
        title: { en: "Wiring", hi: "वायरिंग" },
        summary: { en: "Summary", hi: "सारांश" },
        domain: "electrical",
        parts: [],
        zones: [],
        hazards: [],
        credential_policy: {
          profile: "demo",
          min_consecutive_clean_runs: 1,
          mastery_threshold: 0.5,
          require_exam_mode: false,
          require_cosign: true,
        },
        steps: [
          {
            id: "s1",
            order: 1,
            title: { en: "Earth", hi: "अर्थ" },
            instruction: { en: "Insert green", hi: "हरा तार लगाएँ" },
            source_segment: { start_ms: 0, end_ms: 2000 },
            success_predicates: [],
            edge_checks: [],
            common_errors: [],
            tips: [],
            expected_duration_s: 2,
            critical: false,
          },
        ],
      },
      created_at: "2026-11-27T00:00:00Z",
      updated_at: "2026-11-27T00:00:00Z",
    },
  },
};

vi.mock("@/lib/api/useApiQuery", () => ({
  useApiQuery: () => MOCK_RESULT,
}));

describe("SkillReviewPage", () => {
  it("pins lint issues and disables Approve while lint issues exist", () => {
    render(
      <I18nProvider>
        <SkillReviewPage />
      </I18nProvider>,
    );
    expect(screen.getByText(/Missing edge check/)).toBeTruthy();
    const buttons = screen.getAllByRole("button");
    const approveBtn = buttons[buttons.length - 1] as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);
  });
});
