// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import DashboardPage from "@/app/dashboard/page";
import { I18nProvider } from "@/lib/i18n/I18nProvider";

vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    api: {},
    me: { memberships: [{ org_id: "10000000-0000-4000-8000-000000000002", roles: ["owner"] }] },
  }),
}));

const MOCK_DASH = {
  reload: vi.fn(),
  state: {
    kind: "ready" as const,
    data: {
      org_id: "10000000-0000-4000-8000-000000000002",
      skill_matrix: [{ user_id: "u1", display_name: "Pooja (demo)", skill_version_id: "sv1", status: "certified" }],
      time_to_competency: [{ user_id: "u1", skill_version_id: "sv1", hours: 1.5, sessions_count: 2, certified_at: "2026-11-27T00:00:00Z" }],
      step_hotspots: [{ skill_version_id: "sv1", step_id: "s3", runs: 4, error_events: 2, error_rate: 0.5 }],
      credentials: [{ id: "c1", display_name: "Pooja (demo)", status: "active", issued_at: "2026-11-27T00:00:00Z" }],
      data_earnings: { licences_count: 1, gross_paise: 1000000, worker_paise: 650000 },
      agent_activity: { calls: 12, cost_usd: 0.0042 },
    },
  },
};

vi.mock("@/lib/api/useApiQuery", () => ({
  useApiQuery: () => MOCK_DASH,
}));

describe("DashboardPage", () => {
  it("renders all 6 panels from dashboard endpoint", () => {
    render(
      <I18nProvider>
        <DashboardPage />
      </I18nProvider>,
    );
    expect(screen.getByText("certified")).toBeTruthy();
    expect(screen.getByText("50% (2)")).toBeTruthy();
    expect(screen.getByText(/6500\.00/)).toBeTruthy();
    expect(screen.getByText(/12 calls/)).toBeTruthy();
  });
});
