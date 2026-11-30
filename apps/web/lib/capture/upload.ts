/**
 * Upload of a blurred demo recording to its signed storage URL (BUILD_PLAN 25.2).
 * Any network failure or non-2xx response is an UploadFailedError, so the
 * capture page can show a bilingual error and offer a retry.
 */

export class UploadFailedError extends Error {
  constructor(readonly status: number | null) {
    super(status === null ? "clip upload failed: network" : `clip upload failed: HTTP ${status}`);
    this.name = "UploadFailedError";
  }
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export async function putClipBlob(
  signedUrl: string,
  blob: Blob,
  mimeType: string,
  fetchFn: FetchFn = fetch,
): Promise<void> {
  let res: Response;
  try {
    res = await fetchFn(signedUrl, { method: "PUT", headers: { "Content-Type": mimeType }, body: blob });
  } catch {
    throw new UploadFailedError(null);
  }
  if (!res.ok) throw new UploadFailedError(res.status);
}
