/**
 * 16 kHz mono PCM16 microphone capture streamed to the Gemini Live session
 * through an inline AudioWorklet (BUILD_PLAN 16.6).
 */
import { encodeMicChunk } from "./pcm";

export interface MicHandle {
  setMuted(muted: boolean): void;
  stop(): void;
}

const WORKLET_NAME = "parampara-mic-capture";
const WORKLET_SOURCE = `
class MicCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", MicCapture);
`;

/** Starts mic capture; resolves null when the mic or AudioWorklet is unavailable or denied. */
export async function startMic(onChunk: (base64Pcm16k: string) => void): Promise<MicHandle | null> {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
    return null;
  }
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    ctx = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(ctx, WORKLET_NAME);
    let muted = false;
    const rate = ctx.sampleRate;
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (!muted) onChunk(encodeMicChunk(e.data, rate));
    };
    const source = ctx.createMediaStreamSource(stream);
    source.connect(node);
    const liveStream = stream;
    const liveCtx = ctx;
    return {
      setMuted: (m) => { muted = m; },
      stop: () => {
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
        liveStream.getTracks().forEach((t) => t.stop());
        void liveCtx.close();
      },
    };
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => undefined);
    return null;
  }
}
