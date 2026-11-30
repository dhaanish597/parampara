"use client";

/**
 * Runtime hook managing camera, edge engine, Live client, verification,
 * event batching, and completion for CoachWorkspace (BUILD_PLAN 16.7, T-015).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Calibration, LocalizedText, SessionStartResponse, SessionSummary } from "@parampara/contracts";

import type { ApiClient } from "@/lib/api/client";
import { appendSessionEvents, completeSession, refreshLiveToken, saveCalibration, verifySessionStep } from "@/lib/api/endpoints";
import { captureUplinkFrame, type UplinkFrame } from "@/lib/coach/frameUplink";
import { createCoachMachine, type CoachMachine, type CoachSnapshot } from "@/lib/coach/machine";
import { createHazardAudioPlayer, type HazardAudioPlayer } from "@/lib/edge/audio";
import { openCamera, type CameraHandle } from "@/lib/edge/camera";
import type { FrameBuffer } from "@/lib/edge/colour";
import { createEdgeEngine, type EdgeEngineHandle, type EdgeEngineStats } from "@/lib/edge/engine";
import { loadVisionDetectors, type VisionDetectors } from "@/lib/edge/mediapipe";
import { pickText, type Locale } from "@/lib/i18n/translate";
import { createLiveClient, type LiveClientHandle } from "@/lib/live/client";
import { EVENT_BATCH_INTERVAL_MS, LIVE_FRAME_INTERVAL_MS } from "@/lib/live/config";
import { startMic, type MicHandle } from "@/lib/live/mic";
import { createLiveSpeaker, type LiveSpeaker } from "@/lib/live/speaker";
import { handleCoachToolCall } from "@/lib/live/tools";

interface CoachRefs {
  video: React.RefObject<HTMLVideoElement | null>;
  machine: React.RefObject<CoachMachine>;
  engine: React.RefObject<EdgeEngineHandle | null>;
  live: React.RefObject<LiveClientHandle | null>;
  mic: React.RefObject<MicHandle | null>;
  micMuted: React.RefObject<boolean>;
  cam: React.RefObject<CameraHandle | null>;
  det: React.RefObject<VisionDetectors | null>;
  startMs: React.RefObject<number>;
  speaker: React.RefObject<LiveSpeaker>;
  hazardAudio: React.RefObject<HazardAudioPlayer>;
  /** Set true while frames are held back because faces cannot be blurred. */
  onPrivacyHold: React.RefObject<(held: boolean) => void>;
}

/** Face-blurred frame for upload; reports when the privacy gate holds it back. */
function uplinkFrame(refs: CoachRefs, kind: "live" | "verify"): string | null {
  const frame: UplinkFrame = captureUplinkFrame(kind, refs.video.current, refs.det.current);
  if (frame.status !== "no_frame") refs.onPrivacyHold.current(frame.status === "held");
  return frame.status === "ok" ? frame.b64 : null;
}

export function readVideoBuffer(video: HTMLVideoElement | null, width: number, height: number): FrameBuffer | null {
  if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return null;
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

function buildLiveRuntime(
  api: ApiClient, session: SessionStartResponse, refs: CoachRefs, locale: Locale,
  setCaption: (s: string) => void, triggerVerify: (sid: string, trig: "coach") => Promise<void>, sync: () => void,
): LiveClientHandle {
  const nowRel = () => Math.max(0, Date.now() - refs.startMs.current);
  return createLiveClient({
    initialToken: session.live.ephemeral_token,
    model: session.live.model,
    refreshToken: async (h) => (await refreshLiveToken(api, session.session_id, h)).ephemeral_token,
    onAudioChunk: (b64) => refs.speaker.current.enqueuePcm24k(b64),
    onInterrupted: () => refs.speaker.current.flush(),
    onOutputCaption: setCaption,
    onInputCaption: () => undefined,
    onToolCall: (call) => {
      const cur = refs.machine.current.getSnapshot();
      return handleCoachToolCall(call.name, call.args, {
        graph: session.skill_graph, mode: session.mode,
        currentStepId: cur.currentStep?.id ?? null, verifiedSteps: cur.verifiedSteps,
        onRequestStepCheck: (sid) => void triggerVerify(sid, "coach"),
        onRaiseRisk: (sid, desc, hid) => refs.machine.current.recordRisk(sid, desc, nowRel(), hid),
        onGiveHint: (sid, lvl) => refs.machine.current.recordHint(sid, lvl, nowRel()),
        onLogQuestion: (q, tid) => refs.machine.current.recordQuestion(q, nowRel(), tid),
      });
    },
    onStatus: (status) => {
      if (status !== "fallback") return;
      refs.machine.current.enterScriptedFallback();
      const step = refs.machine.current.getSnapshot().currentStep;
      if (step) setCaption(pickText(step.instruction, locale));
      sync();
    },
  });
}

function buildEdgeRuntime(
  session: SessionStartResponse, cal: Calibration, refs: CoachRefs,
  setRukoText: (t: LocalizedText | null) => void, setStats: (s: EdgeEngineStats | null) => void,
  triggerVerify: (sid: string, trig: "edge") => Promise<void>, sync: () => void,
): EdgeEngineHandle {
  return createEdgeEngine({
    graph: session.skill_graph,
    calibration: cal,
    getStepState: () => {
      const s = refs.machine.current.getSnapshot();
      return { currentStepId: s.currentStep?.id ?? "", verifiedSteps: s.verifiedSteps };
    },
    readFrame: (w, h) => readVideoBuffer(refs.video.current, w, h),
    detectHands: (ts) => (refs.video.current && refs.det.current ? refs.det.current.detectHands(refs.video.current, ts) : []),
    onEvent: (ev) => {
      if (ev.kind === "risk") {
        const hz = session.skill_graph.hazards.find((h) => h.id === ev.rule_or_check_id);
        if (hz) {
          setRukoText(hz.interrupt_text);
          refs.hazardAudio.current.play(hz.id, hz.interrupt_text.hi);
          setTimeout(() => setRukoText(null), 2000);
        }
      }
      const act = refs.machine.current.handleEdgeEvent(ev);
      if (act.liveMessage) refs.live.current?.sendText(act.liveMessage);
      if (act.shouldVerifyStepId) void triggerVerify(act.shouldVerifyStepId, "edge");
      sync();
    },
    onStats: setStats,
  });
}

function useCoachRefs(session: SessionStartResponse): CoachRefs {
  const speaker = useRef(createLiveSpeaker());
  const hazardAudio = useRef(
    createHazardAudioPlayer(session.hazard_audio, {
      onDuckStart: () => speaker.current.setDucked(true),
      onDuckEnd: () => speaker.current.setDucked(false),
    }),
  );
  const refs: CoachRefs = {
    video: useRef<HTMLVideoElement | null>(null),
    machine: useRef(createCoachMachine(session.session_id, session.skill_graph, session.mode)),
    engine: useRef<EdgeEngineHandle | null>(null),
    live: useRef<LiveClientHandle | null>(null),
    mic: useRef<MicHandle | null>(null),
    micMuted: useRef(false),
    cam: useRef<CameraHandle | null>(null),
    det: useRef<VisionDetectors | null>(null),
    startMs: useRef<number>(Date.now()),
    speaker,
    hazardAudio,
    onPrivacyHold: useRef<(held: boolean) => void>(() => undefined),
  };
  // One identity for the whole session: the lifecycle effect depends on it.
  const [stableRefs] = useState(refs);
  return stableRefs;
}

function useCoachLifecycle(api: ApiClient, sessionId: string, refs: CoachRefs, sync: () => void): void {
  useEffect(() => {
    let active = true;
    const sp = refs.speaker.current;
    const ha = refs.hazardAudio.current;
    (async () => {
      if (refs.video.current) refs.cam.current = await openCamera(refs.video.current).catch(() => null);
      refs.det.current = await loadVisionDetectors();
      if (active) { refs.machine.current.setPhase("CALIBRATE"); sync(); }
    })();
    const batchId = setInterval(() => {
      const evs = refs.machine.current.drainEvents();
      if (evs.length > 0) void appendSessionEvents(api, sessionId, evs).catch(() => undefined);
    }, EVENT_BATCH_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(batchId);
      refs.engine.current?.stop();
      refs.mic.current?.stop();
      refs.mic.current = null;
      refs.live.current?.close();
      refs.cam.current?.stop();
      refs.det.current?.close();
      sp.dispose();
      ha.dispose();
    };
  }, [api, refs, sessionId, sync]);
}

async function runVerifyCall(
  api: ApiClient, sessionId: string, refs: CoachRefs, stepId: string, trigger: "edge" | "coach" | "manual",
  setCaption: (s: string) => void, sync: () => void, finish: (s: "completed" | "aborted") => Promise<void>,
): Promise<void> {
  const tMs = Math.max(0, Date.now() - refs.startMs.current);
  refs.machine.current.markVerifyStarted(stepId, tMs);
  sync();
  const b64 = uplinkFrame(refs, "verify");
  if (!b64) return;
  const verdict = await verifySessionStep(api, sessionId, {
    step_id: stepId, frame_jpeg_b64: b64, frame_t_ms: tMs,
    edge_summary: { edge_key: refs.machine.current.getSnapshot().phoneCheck === "pass", checks: [] }, trigger,
  }).catch(() => null);
  if (!verdict) return;
  const act = refs.machine.current.handleVerdict(stepId, tMs, verdict);
  if (verdict.coach_hint_hi) setCaption(verdict.coach_hint_hi);
  if (act.liveMessage) refs.live.current?.sendText(act.liveMessage);
  sync();
  if (act.completedAll) await finish("completed");
}

async function finishCoachingRun(
  api: ApiClient, sessionId: string, refs: CoachRefs, status: "completed" | "aborted",
  setSummary: (s: SessionSummary) => void, sync: () => void,
): Promise<void> {
  refs.engine.current?.stop();
  refs.mic.current?.stop();
  refs.mic.current = null;
  refs.live.current?.close();
  await appendSessionEvents(api, sessionId, refs.machine.current.drainEvents()).catch(() => undefined);
  const res = await completeSession(api, sessionId, {
    status, coach: refs.machine.current.getSnapshot().coachMode, edge_fps: refs.engine.current?.getMedianFps() ?? null,
  }).catch(() => null);
  if (res) setSummary(res);
  refs.machine.current.setPhase(status === "completed" ? "SUMMARY" : "ABORTED");
  sync();
}

function attachMic(refs: CoachRefs): void {
  void startMic((b64) => refs.live.current?.sendPcm16k(b64)).then((mic) => {
    if (!mic) return;
    mic.setMuted(refs.micMuted.current);
    if (refs.machine.current.getSnapshot().phase === "COACHING") refs.mic.current = mic;
    else mic.stop();
  });
}

async function beginCoachingRun(
  api: ApiClient, session: SessionStartResponse, refs: CoachRefs, cal: Calibration, locale: Locale,
  setCalibration: (c: Calibration) => void, setRukoText: (t: LocalizedText | null) => void,
  setStats: (s: EdgeEngineStats | null) => void, setCaption: (s: string) => void,
  triggerVerify: (sid: string, trig: "edge" | "coach") => Promise<void>, sync: () => void,
): Promise<void> {
  setCalibration(cal);
  await saveCalibration(api, session.session_id, cal).catch(() => undefined);
  refs.startMs.current = Date.now();
  refs.machine.current.setPhase("COACHING");
  sync();
  refs.engine.current = buildEdgeRuntime(session, cal, refs, setRukoText, setStats, triggerVerify, sync);
  refs.engine.current.start();
  refs.live.current = buildLiveRuntime(api, session, refs, locale, setCaption, triggerVerify, sync);
  void refs.live.current.connect();
  attachMic(refs);
  const timer = setInterval(() => {
    if (refs.machine.current.getSnapshot().phase !== "COACHING") { clearInterval(timer); return; }
    const jpg = uplinkFrame(refs, "live");
    if (jpg) refs.live.current?.sendJpegFrame(jpg);
  }, LIVE_FRAME_INTERVAL_MS);
}

function applyMute(refs: CoachRefs, muted: boolean): boolean {
  refs.speaker.current.setMuted(muted);
  refs.micMuted.current = muted;
  refs.mic.current?.setMuted(muted);
  return muted;
}

export function useCoachSession(api: ApiClient, session: SessionStartResponse, locale: Locale) {
  const refs = useCoachRefs(session);
  const [snap, setSnap] = useState<CoachSnapshot>(() => refs.machine.current.getSnapshot());
  const [calibration, setCalibration] = useState<Calibration | null>(null);
  const [stats, setStats] = useState<EdgeEngineStats | null>(null);
  const [caption, setCaption] = useState("");
  const [rukoText, setRukoText] = useState<LocalizedText | null>(null);
  const [muted, setMuted] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [privacyHold, setPrivacyHold] = useState(false);
  refs.onPrivacyHold.current = setPrivacyHold;
  const sync = useCallback(() => setSnap(refs.machine.current.getSnapshot()), [refs.machine]);
  useCoachLifecycle(api, session.session_id, refs, sync);

  const finishSession = useCallback(
    (status: "completed" | "aborted") => finishCoachingRun(api, session.session_id, refs, status, setSummary, sync),
    [api, refs, session.session_id, sync],
  );
  const triggerVerify = useCallback(
    (sid: string, trig: "edge" | "coach" | "manual") =>
      runVerifyCall(api, session.session_id, refs, sid, trig, setCaption, sync, finishSession),
    [api, finishSession, refs, session.session_id, sync],
  );
  const startCoaching = useCallback(
    (cal: Calibration) =>
      beginCoachingRun(api, session, refs, cal, locale, setCalibration, setRukoText, setStats, setCaption, triggerVerify, sync),
    [api, locale, refs, session, sync, triggerVerify],
  );
  const confirmManual = useCallback(() => {
    const sid = refs.machine.current.getSnapshot().currentStep?.id;
    if (!sid) return;
    const act = refs.machine.current.confirmStepManually(sid, Math.max(0, Date.now() - refs.startMs.current));
    sync();
    if (act.completedAll) void finishSession("completed");
  }, [finishSession, refs, sync]);
  const toggleMute = useCallback(() => setMuted((m) => applyMute(refs, !m)), [refs]);

  return { videoRef: refs.video, snap, calibration, stats, caption, rukoText, muted, summary, privacyHold, startCoaching, triggerVerify, finishSession, confirmManual, toggleMute };
}
