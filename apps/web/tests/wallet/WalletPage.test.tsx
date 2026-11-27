// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import WalletPage from "@/app/wallet/page";
import { I18nProvider } from "@/lib/i18n/I18nProvider";

vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ api: {} }),
}));

const MOCK_WALLET = {
  reload: vi.fn(),
  state: {
    kind: "ready" as const,
    data: {
      consents: {
        records: [],
        effective_by_clip: {
          "60000000-0000-4000-8000-000000000001": ["train_own_org", "robotics_research"],
        },
      },
      chain: { ok: true, length: 4, head_hash: "abcdef1234567890", first_bad_seq: null },
      earnings: { total_paise: 325000, royalty_events: [] },
    },
  },
};

vi.mock("@/lib/api/useApiQuery", () => ({
  useApiQuery: () => MOCK_WALLET,
}));

describe("WalletPage", () => {
  it("shows chain verified badge and gates grant on comprehension Yes answer", () => {
    render(
      <I18nProvider>
        <WalletPage />
      </I18nProvider>,
    );
    expect(screen.getByText(/abcdef123456/)).toBeTruthy();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "60000000-0000-4000-8000-000000000001" } });
    const confirmBtn = screen.getByRole("button", { name: /पक्की करें|Confirm consent/ }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^हाँ$|^Yes$/ }));
    expect(confirmBtn.disabled).toBe(false);
  });
});
