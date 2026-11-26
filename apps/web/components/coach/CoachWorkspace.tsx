"use client";

/**
 * Mobile-first Live Coach workspace (BUILD_PLAN 16.7, 18.4, 25.3, T-015 & T-020).
 */
import Link from "next/link";
import { useState } from "react";
import type { Calibration, SessionStartResponse } from "@parampara/contracts";

import { CalibrationFlow } from "@/components/coach/CalibrationFlow";
import { EdgeDebugOverlay } from "@/components/coach/EdgeDebugOverlay";
import { EvidencePanel } from "@/components/coach/EvidencePanel";
import { RukoBanner } from "@/components/coach/RukoBanner";
import { TraceDrawer } from "@/components/trace/TraceDrawer";
import { Button } from "@/components/ui/Button";
import { StepChip } from "@/components/ui/StepChip";
import type { ApiClient } from "@/lib/api/client";
import type { CoachSnapshot } from "@/lib/coach/machine";
import { readVideoBuffer, useCoachSession } from "@/lib/coach/useCoachSession";
import type { FrameBuffer } from "@/lib/edge/colour";
import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

export interface CoachWorkspaceProps {
  readonly api: ApiClient;
  readonly session: SessionStartResponse;
}

function fallbackPatch(): FrameBuffer {
  return { width: 32, height: 32, data: new Uint8ClampedArray(32 * 32 * 4).fill(180) };
}

function StepRail({ session, snap }: { session: SessionStartResponse; snap: CoachSnapshot }) {
  const steps = [...session.skill_graph.steps].sort((a, b) => a.order - b.order);
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1">
      {steps.map((s) => {
        const st = snap.verifiedSteps.includes(s.id) ? "done" : snap.currentStep?.id === s.id ? "current" : "pending";
        return <StepChip key={s.id} order={s.order} title={s.title} state={st} critical={s.critical} />;
      })}
    </ol>
  );
}

function ZoneCircles({ calibration }: { calibration: Calibration | null }) {
  if (!calibration) return null;
  return (
    <>
      {calibration.zones.map((z) => (
        <span
          key={z.zone_id}
          style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${Math.round(z.radius * 200)}%`, aspectRatio: "1 / 1" }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-accent/15"
        />
      ))}
    </>
  );
}

function CoachHeader({
  session, snap, onTrace, onEnd,
}: {
  session: SessionStartResponse; snap: CoachSnapshot; onTrace: () => void; onEnd: () => void;
}) {
  const { t } = useT();
  const cur = Math.min(snap.currentStepIndex + 1, session.skill_graph.steps.length);
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-3 py-2">
      <div className="flex items-center gap-2 text-sm">
        <span className="rounded-lg bg-accent-soft px-2 py-1 font-semibold text-accent-strong">
          {t(`coach.mode.${session.mode}`)}
        </span>
        {snap.coachMode === "scripted" ? (
          <span className="rounded-lg bg-warn-soft px-2 py-1 text-xs font-medium text-warn">{t("coach.scriptedBadge")}</span>
        ) : null}
        <span className="text-ink-soft">{t("coach.stepProgress", { current: cur, total: session.skill_graph.steps.length })}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={onTrace}>{t("header.trace")}</Button>
        <Button variant="secondary" onClick={onEnd}>{t("coach.endSession")}</Button>
      </div>
    </header>
  );
}

function CoachingControls({
  snap, caption, muted, onCheck, onToggleMute, onManualConfirm,
}: {
  snap: CoachSnapshot; caption: string; muted: boolean;
  onCheck: () => void; onToggleMute: () => void; onManualConfirm: () => void;
}) {
  const { t, locale } = useT();
  const text = caption || (snap.currentStep ? pickText(snap.currentStep.instruction, locale) : t("coach.captionEmpty"));
  return (
    <>
      <EvidencePanel
        phoneCheck={snap.phoneCheck} aiCheck={snap.aiCheck} verdict={snap.latestVerdict}
        manualConfirmAllowed={snap.manualConfirmAllowed} onManualConfirm={onManualConfirm}
      />
      <div className="rounded-2xl border border-line bg-surface p-3">
        <p className="min-h-12 text-base font-medium text-ink">{text}</p>
        <div className="mt-3 flex gap-2">
          <Button onClick={onCheck} disabled={snap.verifyInFlight || !snap.currentStep}>
            {snap.verifyInFlight ? t("coach.checking") : t("coach.checkNow")}
          </Button>
          <Button variant="secondary" onClick={onToggleMute}>{muted ? t("coach.unmute") : t("coach.mute")}</Button>
        </div>
      </div>
    </>
  );
}

export function CoachWorkspace({ api, session }: CoachWorkspaceProps) {
  const { t, locale } = useT();
  const [traceOpen, setTraceOpen] = useState(false);
  const rt = useCoachSession(api, session, locale);
  const { snap } = rt;
  const activeCoaching = snap.phase === "COACHING" || snap.phase === "SCRIPTED_FALLBACK";
  const calibrating = snap.phase === "CALIBRATE" || snap.phase === "INIT";
  return (
    <section className="flex flex-col gap-3 pb-4">
      <RukoBanner text={rt.rukoText} />
      <CoachHeader session={session} snap={snap} onTrace={() => setTraceOpen(true)} onEnd={() => void rt.finishSession("aborted")} />
      <p className="rounded-xl bg-warn-soft px-3 py-1.5 text-xs font-medium text-warn">{t("safety.neverPowered")}</p>
      <StepRail session={session} snap={snap} />
      <div className="relative overflow-hidden rounded-2xl bg-black">
        <video ref={rt.videoRef} playsInline muted className="aspect-video w-full object-cover" />
        <ZoneCircles calibration={rt.calibration} />
        <div className="absolute right-2 top-2"><EdgeDebugOverlay stats={rt.stats} /></div>
      </div>
      {calibrating ? <CalibrationFlow graph={session.skill_graph} sampleCenterPatch={() => readVideoBuffer(rt.videoRef.current, 160, 90) ?? fallbackPatch()} onComplete={(c) => void rt.startCoaching(c)} /> : null}
      {activeCoaching ? <CoachingControls snap={snap} caption={rt.caption} muted={rt.muted} onCheck={() => snap.currentStep && void rt.triggerVerify(snap.currentStep.id, "manual")} onToggleMute={rt.toggleMute} onManualConfirm={rt.confirmManual} /> : null}
      {rt.summary ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-ok bg-ok-soft p-4">
          <h2 className="text-h2 font-semibold text-ok">{t("coach.completeTitle")}</h2>
          <Link href={`/sessions/${session.session_id}`} className="inline-flex min-h-touch items-center justify-center rounded-xl bg-accent px-4 py-2 font-medium text-white">{t("coach.viewSummary")}</Link>
        </div>
      ) : null}
      <TraceDrawer open={traceOpen} onClose={() => setTraceOpen(false)} scope={{ session_id: session.session_id }} />
    </section>
  );
}
