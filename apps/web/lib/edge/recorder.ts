/**
 * Canvas + mic MediaRecorder wrapper (BUILD_PLAN 17.1, T-025).
 * Records blurred canvas at 30 fps + mic audio at 1.5 Mbps with 2 s chunks.
 */

const CANDIDATE_MIMES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
] as const;

export function pickRecorderMimeType(
  isSupported?: (mime: string) => boolean,
): string {
  const check =
    isSupported ??
    ((m: string) =>
      typeof MediaRecorder !== "undefined" &&
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(m));
  for (const mime of CANDIDATE_MIMES) {
    if (check(mime)) return mime;
  }
  return "video/webm";
}

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export interface CanvasRecorderHandle {
  mimeType: string;
  start: () => void;
  stop: () => Promise<RecordedClip>;
}

export function createCanvasRecorder(
  canvas: HTMLCanvasElement,
  audioStream?: MediaStream | null,
  fps = 30,
  videoBitsPerSecond = 1_500_000,
): CanvasRecorderHandle {
  const mimeType = pickRecorderMimeType();
  const tracks: MediaStreamTrack[] = [...canvas.captureStream(fps).getVideoTracks()];
  if (audioStream) {
    tracks.push(...audioStream.getAudioTracks());
  }
  const combined = new MediaStream(tracks);
  const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond });
  const chunks: Blob[] = [];
  let startedAt = 0;

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return {
    mimeType,
    start: () => {
      chunks.length = 0;
      startedAt = Date.now();
      recorder.start(2000);
    },
    stop: () =>
      new Promise<RecordedClip>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          resolve({ blob, mimeType, durationMs: Math.max(1, Date.now() - startedAt) });
        };
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          resolve({ blob: new Blob(chunks, { type: mimeType }), mimeType, durationMs: 1 });
        }
      }),
  };
}
