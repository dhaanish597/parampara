import { describe, expect, it, vi } from "vitest";

import { putClipBlob, UploadFailedError } from "@/lib/capture/upload";

const BLOB = new Blob(["x"], { type: "video/webm" });

describe("putClipBlob (BUILD_PLAN 25.2)", () => {
  it("resolves when the signed URL accepts the upload", async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 200 }));
    await expect(putClipBlob("https://signed.example/put", BLOB, "video/webm", fetchFn)).resolves.toBeUndefined();
    expect(fetchFn).toHaveBeenCalledWith("https://signed.example/put", expect.objectContaining({ method: "PUT" }));
  });

  it("throws UploadFailedError when the storage rejects the upload", async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 403 }));
    await expect(putClipBlob("u", BLOB, "video/webm", fetchFn)).rejects.toBeInstanceOf(UploadFailedError);
  });

  it("throws UploadFailedError when the network fails", async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError("offline"); });
    await expect(putClipBlob("u", BLOB, "video/webm", fetchFn)).rejects.toBeInstanceOf(UploadFailedError);
  });
});
