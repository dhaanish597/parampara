/**
 * Gemini Live browser client with ephemeral token auth, resumption handles,
 * GoAway reconnects (CR-004), and scripted fallback signalling (BUILD_PLAN 16.6, T-015).
 */

import { LIVE_FAILURES_FOR_FALLBACK, MAX_LIVE_RECONNECTS, MODEL_LIVE } from "./config";
import type { ToolScheduling } from "./tools";

export interface LiveToolInvocation {
  readonly id: string;
  readonly name: string;
  readonly args: Record<string, unknown>;
}

export interface LiveClientOptions {
  readonly initialToken: string;
  readonly model?: string;
  readonly refreshToken: (resumptionHandle: string | null) => Promise<string>;
  readonly onAudioChunk: (base64Pcm24k: string) => void;
  readonly onInterrupted: () => void;
  readonly onOutputCaption: (text: string) => void;
  readonly onInputCaption: (text: string) => void;
  readonly onToolCall: (
    call: LiveToolInvocation,
  ) => { response: Record<string, unknown>; scheduling: ToolScheduling };
  readonly onStatus: (status: "connecting" | "connected" | "reconnecting" | "fallback" | "closed") => void;
}

export interface LiveClientHandle {
  connect(): Promise<void>;
  sendText(text: string): void;
  sendJpegFrame(base64Jpeg: string): void;
  sendPcm16k(base64Pcm: string): void;
  close(): void;
}

interface RawLiveSession {
  sendClientContent(input: unknown): void;
  sendRealtimeInput(input: unknown): void;
  sendToolResponse(input: unknown): void;
  close(): void;
}

interface ClientState {
  session: RawLiveSession | null;
  handle: string | null;
  closed: boolean;
  failures: number;
  reconnects: number;
}

function handleServerMsg(
  msg: Record<string, unknown>,
  opts: LiveClientOptions,
  sendToolResp: (id: string, name: string, response: Record<string, unknown>, scheduling: ToolScheduling) => void,
  onHandle: (h: string) => void,
  onGoAway: () => void,
): void {
  const resumption = msg.sessionResumptionUpdate as { newHandle?: string } | undefined;
  if (resumption?.newHandle) onHandle(resumption.newHandle);
  if (msg.goAway) onGoAway();
  const sc = msg.serverContent as Record<string, unknown> | undefined;
  if (sc?.interrupted) opts.onInterrupted();
  const outTx = (sc?.outputTranscription as { text?: string } | undefined)?.text;
  if (outTx) opts.onOutputCaption(outTx);
  const inTx = (sc?.inputTranscription as { text?: string } | undefined)?.text;
  if (inTx) opts.onInputCaption(inTx);
  const parts = ((sc?.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined)?.parts) ?? [];
  for (const p of parts) {
    const inline = p.inlineData as { data?: string; mimeType?: string } | undefined;
    if (inline?.data && inline.mimeType?.startsWith("audio/")) opts.onAudioChunk(inline.data);
  }
  const tc = msg.toolCall as { functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> } | undefined;
  for (const fn of tc?.functionCalls ?? []) {
    if (!fn.name) continue;
    const call: LiveToolInvocation = { id: fn.id ?? fn.name, name: fn.name, args: fn.args ?? {} };
    const reply = opts.onToolCall(call);
    sendToolResp(call.id, call.name, reply.response, reply.scheduling);
  }
}

async function openLiveSocket(
  st: ClientState,
  opts: LiveClientOptions,
  token: string,
  onDrop: () => void,
): Promise<void> {
  if (!token || token.startsWith("local-stub-") || token === "live-unavailable" || token === "auth_tokens/offline_test_token") {
    st.failures += 1;
    opts.onStatus("fallback");
    return;
  }
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1alpha" } });
  st.session = (await ai.live.connect({
    model: opts.model ?? MODEL_LIVE,
    callbacks: {
      onopen: () => { st.failures = 0; opts.onStatus("connected"); },
      onmessage: (msg: unknown) =>
        handleServerMsg(
          (msg ?? {}) as Record<string, unknown>,
          opts,
          (id, name, response, scheduling) =>
            st.session?.sendToolResponse({ functionResponses: [{ id, name, response, scheduling }] }),
          (h) => { st.handle = h; },
          onDrop,
        ),
      onerror: onDrop,
      onclose: () => { if (!st.closed) onDrop(); },
    },
  })) as unknown as RawLiveSession;
}

export function createLiveClient(opts: LiveClientOptions): LiveClientHandle {
  const st: ClientState = { session: null, handle: null, closed: false, failures: 0, reconnects: 0 };
  async function reconnect(): Promise<void> {
    if (st.closed) return;
    st.session = null;
    st.failures += 1;
    if (st.failures >= LIVE_FAILURES_FOR_FALLBACK || st.reconnects >= MAX_LIVE_RECONNECTS) {
      opts.onStatus("fallback");
      return;
    }
    st.reconnects += 1;
    opts.onStatus("reconnecting");
    try {
      await openLiveSocket(st, opts, await opts.refreshToken(st.handle), () => void reconnect());
    } catch {
      opts.onStatus("fallback");
    }
  }
  return {
    async connect() {
      opts.onStatus("connecting");
      try { await openLiveSocket(st, opts, opts.initialToken, () => void reconnect()); }
      catch { await reconnect(); }
    },
    sendText: (text) => st.session?.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true }),
    sendJpegFrame: (b64) => st.session?.sendRealtimeInput({ media: { data: b64, mimeType: "image/jpeg" } }),
    sendPcm16k: (b64) => st.session?.sendRealtimeInput({ audio: { data: b64, mimeType: "audio/pcm;rate=16000" } }),
    close: () => { st.closed = true; st.session?.close(); st.session = null; opts.onStatus("closed"); },
  };
}
