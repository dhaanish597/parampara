/**
 * Browser camera and microphone access (BUILD_PLAN 17.1, T-014).
 * Requests 1280x720 rear camera + audio, falling back gracefully on laptops
 * or fake-camera test environments.
 */

export interface CameraHandle {
  readonly stream: MediaStream;
  stop(): void;
}

export async function openCamera(
  videoEl: HTMLVideoElement,
  options: { withAudio?: boolean } = {},
): Promise<CameraHandle> {
  const withAudio = options.withAudio ?? true;
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera API unavailable in this browser");
  }
  const preferred: MediaStreamConstraints = {
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: withAudio,
  };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(preferred);
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
  videoEl.srcObject = stream;
  videoEl.muted = true;
  videoEl.playsInline = true;
  await videoEl.play().catch(() => undefined);
  return {
    stream,
    stop() {
      for (const track of stream.getTracks()) track.stop();
      if (videoEl.srcObject === stream) videoEl.srcObject = null;
    },
  };
}
