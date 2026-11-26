/**
 * 24 kHz PCM16 speaker queue with interrupt flush and hazard ducking
 * (BUILD_PLAN 16.6, T-015).
 */

export interface LiveSpeaker {
  enqueuePcm24k(base64Pcm: string): void;
  flush(): void;
  setDucked(ducked: boolean): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

interface SpeakerState {
  ctx: AudioContext | null;
  gain: GainNode | null;
  nextStart: number;
  ducked: boolean;
  muted: boolean;
  active: AudioBufferSourceNode[];
}

function decodePcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const bin = atob(base64);
  const samples = Math.floor(bin.length / 2);
  const out = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const val = (bin.charCodeAt(i * 2 + 1) << 8) | bin.charCodeAt(i * 2);
    out[i] = (val >= 0x8000 ? val - 0x10000 : val) / 32768;
  }
  return out;
}

function applyGain(st: SpeakerState): void {
  if (st.gain) st.gain.gain.value = st.muted ? 0 : st.ducked ? 0.1 : 1;
}

function ensureAudio(st: SpeakerState): boolean {
  if (typeof window === "undefined" || typeof AudioContext === "undefined") return false;
  if (!st.ctx) {
    st.ctx = new AudioContext({ sampleRate: 24000 });
    st.gain = st.ctx.createGain();
    st.gain.connect(st.ctx.destination);
    applyGain(st);
  }
  return Boolean(st.ctx && st.gain);
}

function enqueueChunk(st: SpeakerState, base64Pcm: string): void {
  if (!base64Pcm || !ensureAudio(st) || !st.ctx || !st.gain) return;
  const samples = decodePcm16ToFloat32(base64Pcm);
  if (samples.length === 0) return;
  const buf = st.ctx.createBuffer(1, samples.length, 24000);
  buf.copyToChannel(samples, 0);
  const src = st.ctx.createBufferSource();
  src.buffer = buf;
  src.connect(st.gain);
  const startAt = Math.max(st.ctx.currentTime, st.nextStart);
  src.start(startAt);
  st.nextStart = startAt + buf.duration;
  st.active.push(src);
  src.onended = () => {
    const idx = st.active.indexOf(src);
    if (idx >= 0) st.active.splice(idx, 1);
  };
}

function flushSources(st: SpeakerState): void {
  for (const src of st.active.splice(0)) {
    try { src.stop(); } catch { /* already stopped */ }
  }
  if (st.ctx) st.nextStart = st.ctx.currentTime;
}

export function createLiveSpeaker(): LiveSpeaker {
  const st: SpeakerState = { ctx: null, gain: null, nextStart: 0, ducked: false, muted: false, active: [] };
  return {
    enqueuePcm24k: (b64) => enqueueChunk(st, b64),
    flush: () => flushSources(st),
    setDucked: (d) => { st.ducked = d; applyGain(st); },
    setMuted: (m) => { st.muted = m; applyGain(st); },
    dispose() {
      flushSources(st);
      if (st.ctx) void st.ctx.close();
      st.ctx = null;
      st.gain = null;
    },
  };
}
