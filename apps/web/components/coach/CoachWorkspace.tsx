"use client";

/**
 * Mobile-first Live Coach workspace (BUILD_PLAN 16.7, 18.4, 25.3, T-015 & T-020).
 */
import { useState } from "react";
import type { Calibration, SessionStartResponse } from "@parampara/contracts";

import { CalibrationFlow } from "@/components/coach/CalibrationFlow";
import { EdgeDebugOverlay } from "@/components/coach/EdgeDebugOverlay";
import { EvidencePanel } from "@/components/coach/EvidencePanel";
import { RukoBanner } from "@/components/coach/RukoBanner";
import { TraceDrawer } from "@/components/trace/TraceDrawer";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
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
    <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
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
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-saffron/20"
        />
      ))}
    </>
  );
}

const GLASS = "bg-black/45 text-white backdrop-blur-md ring-1 ring-white/15";

function CoachHeader({
  session, snap, onTrace, onEnd,
}: {
  session: SessionStartResponse; snap: CoachSnapshot; onTrace: () => void; onEnd: () => void;
}) {
  const { t } = useT();
  const cur = Math.min(snap.currentStepIndex + 1, session.skill_graph.steps.length);
  return (
    <header className={`absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 ${GLASS}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="saffron">{t(`coach.mode.${session.mode}`)}</Badge>
        {snap.coachMode === "scripted" ? <Badge tone="warn">{t("coach.scriptedBadge")}</Badge> : null}
        <span className="font-semibold">{t("coach.stepProgress", { current: cur, total: session.skill_graph.steps.length })}</span>
      </div>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={onTrace} className="!text-white hover:!bg-white/15">
          <Icon name="activity" size={16} />
          {t("header.trace")}
        </Button>
        <Button variant="danger" size="sm" onClick={onEnd}>{t("coach.endSession")}</Button>
      </div>
    </header>
  );
}

function CaptionBar({ snap, caption }: { snap: CoachSnapshot; caption: string }) {
  const { t, locale } = useT();
  const text = caption || (snap.currentStep ? pickText(snap.currentStep.instruction, locale) : t("coach.captionEmpty"));
  return (
    <p aria-live="polite" className={`absolute inset-x-3 bottom-3 min-h-16 rounded-2xl px-5 py-4 text-xl font-semibold leading-snug sm:text-2xl ${GLASS}`}>
      {text}
    </p>
  );
}

function CoachingControls({
  snap, muted, onCheck, onToggleMute, onManualConfirm,
}: {
  snap: CoachSnapshot; muted: boolean;
  onCheck: () => void; onToggleMute: () => void; onManualConfirm: () => void;
}) {
  const { t } = useT();
  return (
    <>
      <EvidencePanel
        phoneCheck={snap.phoneCheck} aiCheck={snap.aiCheck} verdict={snap.latestVerdict}
        manualConfirmAllowed={snap.manualConfirmAllowed} onManualConfirm={onManualConfirm}
      />
      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" loading={snap.verifyInFlight} onClick={onCheck} disabled={!snap.currentStep}>
          <Icon name="check" size={20} />
          {snap.verifyInFlight ? t("coach.checking") : t("coach.checkNow")}
        </Button>
        <Button size="lg" variant="secondary" onClick={onToggleMute}>
          <Icon name="mic" size={20} />
          {muted ? t("coach.unmute") : t("coach.mute")}
        </Button>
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
    <section className="grid gap-4 pb-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <RukoBanner text={rt.rukoText} />
      <div className="flex min-w-0 flex-col gap-3">
        <div className="relative overflow-hidden rounded-[1.5rem] bg-black shadow-lift">
          <video ref={rt.videoRef} playsInline muted className="aspect-[3/4] w-full object-cover sm:aspect-video" />
          <ZoneCircles calibration={rt.calibration} />
          <CoachHeader session={session} snap={snap} onTrace={() => setTraceOpen(true)} onEnd={() => void rt.finishSession("aborted")} />
          <div className="absolute right-3 top-20"><EdgeDebugOverlay stats={rt.stats} /></div>
          {activeCoaching ? <CaptionBar snap={snap} caption={rt.caption} /> : null}
        </div>
        <Badge tone="warn" icon="bolt" size="md" className="self-start">{t("safety.neverPowered")}</Badge>
        {rt.privacyHold ? <p role="status" className="text-sm text-warn">{t("coach.privacyHold")}</p> : null}
      </div>
      <aside className="flex min-w-0 flex-col gap-3">
        <StepRail session={session} snap={snap} />
        {calibrating ? <CalibrationFlow graph={session.skill_graph} sampleCenterPatch={() => readVideoBuffer(rt.videoRef.current, 160, 90) ?? fallbackPatch()} onComplete={(c) => void rt.startCoaching(c)} /> : null}
        {activeCoaching ? <CoachingControls snap={snap} muted={rt.muted} onCheck={() => snap.currentStep && void rt.triggerVerify(snap.currentStep.id, "manual")} onToggleMute={rt.toggleMute} onManualConfirm={rt.confirmManual} /> : null}
        {rt.summary ? (
          <Card tone="ok" className="flex flex-col gap-3">
            <h2 className="text-h2 text-ok">{t("coach.completeTitle")}</h2>
            <LinkButton href={`/sessions/${session.session_id}`} size="lg">{t("coach.viewSummary")}</LinkButton>
          </Card>
        ) : null}
      </aside>
      <TraceDrawer open={traceOpen} onClose={() => setTraceOpen(false)} scope={{ session_id: session.session_id }} />
    </section>
  );
}
