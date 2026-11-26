"use client";

/**
 * Two-step zone tap and part colour calibration flow with overlap gate
 * (BUILD_PLAN 17.3, T-014 AC2).
 */
import { useState } from "react";
import type { Calibration, Part, PartProfile, SkillGraph, Zone, ZoneCalibration } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { buildPartProfile, buildZoneCalibration, checkProfileOverlap } from "@/lib/edge/calibrate";
import type { FrameBuffer } from "@/lib/edge/colour";
import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

export interface CalibrationFlowProps {
  readonly graph: SkillGraph;
  readonly sampleCenterPatch: () => FrameBuffer | null;
  readonly onComplete: (calibration: Calibration) => void;
  readonly frameSize?: { width: number; height: number };
}

function defaultZones(graph: SkillGraph): ZoneCalibration[] {
  const n = Math.max(1, graph.zones.length);
  return graph.zones.map((z, idx) =>
    buildZoneCalibration(z.id, Math.round(((idx + 1) / (n + 1)) * 100) / 100, 0.55, 0.06),
  );
}

function ZoneTapOverlay({
  zones, activeId, onTap,
}: {
  zones: readonly ZoneCalibration[];
  activeId: string;
  onTap: (x: number, y: number) => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      aria-label={t("calibrate.tapCanvas")}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const x = Math.max(0.05, Math.min(0.95, (e.clientX - r.left) / r.width));
        const y = Math.max(0.05, Math.min(0.95, (e.clientY - r.top) / r.height));
        onTap(Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000);
      }}
      className="relative h-56 w-full overflow-hidden rounded-2xl border-2 border-accent bg-black/30"
    >
      {zones.map((z) => {
        const cls = z.zone_id === activeId ? "border-white bg-accent/40" : "border-white/70 bg-black/20";
        return (
          <span
            key={z.zone_id}
            style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${Math.round(z.radius * 200)}%`, aspectRatio: "1 / 1" }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${cls}`}
          />
        );
      })}
    </button>
  );
}

function ZoneStepPanel({
  zone, zoneCal, zones, index, total, onUpdate, onConfirm,
}: {
  zone: Zone; zoneCal: ZoneCalibration; zones: readonly ZoneCalibration[];
  index: number; total: number; onUpdate: (patch: Partial<ZoneCalibration>) => void; onConfirm: () => void;
}) {
  const { t, locale } = useT();
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-h2 font-semibold">{t("calibrate.zonesTitle", { current: index + 1, total })}</h2>
      <p className="text-ink-soft">{pickText(zone.calibration_prompt, locale)}</p>
      <ZoneTapOverlay zones={zones} activeId={zone.id} onTap={(x, y) => onUpdate({ x, y })} />
      <label className="flex items-center justify-between gap-3 text-sm text-ink-soft">
        <span>{t("calibrate.radiusLabel")}</span>
        <input
          type="range" min={0.03} max={0.12} step={0.005} value={zoneCal.radius}
          onChange={(e) => onUpdate({ radius: Number(e.target.value) })} className="w-44"
        />
      </label>
      <Button onClick={onConfirm}>{t("calibrate.confirmZone")}</Button>
    </section>
  );
}

function PartStepPanel({
  part, index, total, overlapMsg, onSample,
}: {
  part: Part | undefined; index: number; total: number; overlapMsg: string | null; onSample: () => void;
}) {
  const { t, locale } = useT();
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-h2 font-semibold">{t("calibrate.partsTitle", { current: index + 1, total })}</h2>
      {part ? <p className="text-ink-soft">{t("calibrate.partPrompt", { part: pickText(part.name, locale) })}</p> : null}
      <div className="relative flex h-44 w-full items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-black/20">
        <div className="h-20 w-20 rounded-xl border-2 border-white" />
      </div>
      {overlapMsg ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{overlapMsg}</p>
      ) : null}
      <Button onClick={onSample}>{t("calibrate.samplePart")}</Button>
    </section>
  );
}

export function CalibrationFlow({
  graph, sampleCenterPatch, onComplete, frameSize = { width: 320, height: 180 },
}: CalibrationFlowProps) {
  const { t } = useT();
  const [phase, setPhase] = useState<"zones" | "parts">("zones");
  const [zones, setZones] = useState<ZoneCalibration[]>(() => defaultZones(graph));
  const [zoneIdx, setZoneIdx] = useState(0);
  const [partIdx, setPartIdx] = useState(0);
  const [items, setItems] = useState<Array<{ profile: PartProfile; samples: FrameBuffer[] }>>([]);
  const [overlapMsg, setOverlapMsg] = useState<string | null>(null);

  function handleSamplePart(): void {
    const part = graph.parts[partIdx];
    const buf = sampleCenterPatch();
    if (!part || !buf) return;
    setOverlapMsg(null);
    const next = [...items.filter((it) => it.profile.part_id !== part.id), { profile: buildPartProfile(part.id, [buf]), samples: [buf] }];
    if (partIdx + 1 < graph.parts.length) { setItems(next); setPartIdx(partIdx + 1); return; }
    if (!checkProfileOverlap(next).ok) { setOverlapMsg(t("calibrate.overlapError")); setItems([]); setPartIdx(0); return; }
    onComplete({ zones, parts: next.map((it) => it.profile), frame_w: frameSize.width, frame_h: frameSize.height, created_at: new Date().toISOString() });
  }

  const activeZone = graph.zones[zoneIdx];
  const activeZoneCal = zones[zoneIdx];
  if (phase === "zones" && activeZone && activeZoneCal) {
    return (
      <ZoneStepPanel
        zone={activeZone} zoneCal={activeZoneCal} zones={zones} index={zoneIdx} total={graph.zones.length}
        onUpdate={(p) => setZones((zs) => zs.map((z, i) => (i === zoneIdx ? { ...z, ...p } : z)))}
        onConfirm={() => (zoneIdx + 1 < graph.zones.length ? setZoneIdx(zoneIdx + 1) : setPhase("parts"))}
      />
    );
  }
  return <PartStepPanel part={graph.parts[partIdx]} index={partIdx} total={graph.parts.length} overlapMsg={overlapMsg} onSample={handleSamplePart} />;
}
