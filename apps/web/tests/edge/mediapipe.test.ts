import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { WASM_CDN } from "../../lib/edge/mediapipe";

const PACKAGE_JSON = new URL("../../node_modules/@mediapipe/tasks-vision/package.json", import.meta.url);

describe("vision runtime URL (BUILD_PLAN 17.1)", () => {
  it("points at the same version as the installed package", () => {
    const { version } = JSON.parse(readFileSync(fileURLToPath(PACKAGE_JSON), "utf8")) as { version: string };

    expect(WASM_CDN).toBe(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/wasm`);
  });
});
