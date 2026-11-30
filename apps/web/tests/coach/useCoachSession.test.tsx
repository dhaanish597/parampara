// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionStartResponse } from "@parampara/contracts";

import type { ApiClient } from "../../lib/api/client";
import { useCoachSession } from "../../lib/coach/useCoachSession";

const camera = vi.hoisted(() => ({ stop: vi.fn(), open: vi.fn() }));

vi.mock("@/lib/edge/camera", () => ({
  openCamera: camera.open.mockImplementation(async () => ({ stop: camera.stop })),
}));
vi.mock("@/lib/edge/mediapipe", () => ({
  loadVisionDetectors: async () => ({ available: true, detectHands: () => [], detectFaces: () => [], close: () => undefined }),
}));

afterEach(cleanup);

const SESSION = {
  session_id: "session-under-test",
  mode: "full",
  hazard_audio: [],
  skill_graph: { steps: [], hazards: [], zones: [], parts: [] },
} as unknown as SessionStartResponse;

describe("useCoachSession lifecycle (BUILD_PLAN 16.7)", () => {
  it("keeps the camera and detectors alive across re-renders", async () => {
    const api = {} as ApiClient;
    const { result, rerender } = renderHook(() => useCoachSession(api, SESSION, "en"));
    result.current.videoRef.current = document.createElement("video");
    await waitFor(() => expect(result.current.snap.phase).toBe("CALIBRATE"));
    const opened = camera.open.mock.calls.length;

    rerender();
    rerender();

    expect(camera.open.mock.calls.length).toBe(opened);
    expect(camera.stop).not.toHaveBeenCalled();
  });
});
