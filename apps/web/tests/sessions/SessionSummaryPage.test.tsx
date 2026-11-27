// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import SessionSummaryPage from "@/app/sessions/[id]/page";
import { I18nProvider } from "@/lib/i18n/I18nProvider";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "40000000-0000-4000-8000-000000000001" }),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ api: {}, activeRole: "supervisor" }),
}));

vi.mock("@/lib/api/useApiQuery", () => ({
  useApiQuery: () => ({
    reload: vi.fn(),
    state: {
      kind: "ready",
      data: {
        session_id: "40000000-0000-4000-8000-000000000001",
        skill_version_id: "30000000-0000-4000-8000-000000000002",
        trainee_user_id: "20000000-0000-4000-8000-000000000003",
        mode: "full",
        status: "completed",
        summary: {
          session_id: "40000000-0000-4000-8000-000000000001",
          mode: "full",
          status: "completed",
          clean_run: true,
          total_ms: 1200,
          steps: [
            {
              step_id: "s1",
              completed: true,
              duration_ms: 1200,
              errors: [],
              hint_level_max: 0,
              two_key: true,
              assurance: "two_key",
            },
          ],
          mastery: [{ step_id: "s1", p_learned: 0.92 }],
          credential_eligible: true,
          next_mode: "exam",
          policy: {
            profile: "demo",
            mastery_threshold: 0.8,
            min_consecutive_clean_runs: 1,
            require_exam_mode: false,
            require_cosign: true,
          },
          coach: "live",
          edge_fps: 15,
        },
        events: [
          {
            session_id: "40000000-0000-4000-8000-000000000001",
            step_id: "s1",
            type: "completed",
            t_ms: 1200,
            payload: {},
          },
        ],
      },
    },
  }),
}));

describe("SessionSummaryPage", () => {
  it("renders clean run, mastery bar, event markers, and certify button for supervisor", () => {
    render(
      <I18nProvider>
        <SessionSummaryPage />
      </I18nProvider>,
    );
    expect(screen.getByText("92%")).toBeTruthy();
    expect(screen.getByText("1.2s")).toBeTruthy();
    expect(screen.getByRole("button")).toBeTruthy();
  });
});
