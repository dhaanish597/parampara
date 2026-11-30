"use client";

/**
 * Voice-only tacit knowledge interview page `/skills/[id]/interview` (BUILD_PLAN 15 & 25.2, T-028).
 */
import { useState } from "react";
import { useParams } from "next/navigation";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { saveInterviewTip, startInterview } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

interface SavedTipView {
  tipId: string;
  stepId: string;
  hi: string;
  en: string;
}

export default function SkillInterviewPage() {
  const params = useParams<{ id: string }>();
  const skillVersionId = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const { api } = useAuth();
  const [active, setActive] = useState(false);
  const [stepId, setStepId] = useState("s2");
  const [tipHi, setTipHi] = useState("");
  const [tipEn, setTipEn] = useState("");
  const [tips, setTips] = useState<SavedTipView[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await startInterview(api, skillVersionId);
      setActive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTip(): Promise<void> {
    if (!tipHi.trim() || !tipEn.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await saveInterviewTip(api, skillVersionId, {
        step_id: stepId,
        text: { hi: tipHi.trim(), en: tipEn.trim() },
      });
      setTips((prev) => [...prev, { tipId: res.tip_id, stepId, hi: tipHi.trim(), en: tipEn.trim() }]);
      setTipHi("");
      setTipEn("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="mic"
        title={t("interview.title")}
        subtitle={t("interview.subtitle")}
        chips={active ? <Badge tone="ok" icon="mic" size="md">{t("interview.activeBadge")}</Badge> : null}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <Card tone="ink" className="bg-lattice-light flex flex-col items-center gap-5 !p-8 text-center">
          <span className={`flex size-28 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/25 ${active ? "animate-beacon" : ""}`}>
            <Icon name="mic" size={48} />
          </span>
          <Button size="lg" variant="secondary" loading={busy && !active} disabled={busy || active} onClick={() => void handleStart()}>
            {t("interview.startButton")}
          </Button>
        </Card>
        <Card className="flex flex-col gap-4">
          <CardTitle icon="skills">{t("interview.saveTipButton")}</CardTitle>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-soft">{t("interview.stepLabel")}</span>
            <input value={stepId} onChange={(e) => setStepId(e.target.value)} className="min-h-touch rounded-xl border border-line bg-bg px-4" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-soft">{t("interview.tipHiLabel")}</span>
            <textarea value={tipHi} onChange={(e) => setTipHi(e.target.value)} rows={2} className="rounded-xl border border-line bg-bg px-4 py-3" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-soft">{t("interview.tipEnLabel")}</span>
            <textarea value={tipEn} onChange={(e) => setTipEn(e.target.value)} rows={2} className="rounded-xl border border-line bg-bg px-4 py-3" />
          </label>
          <Button variant="secondary" disabled={busy || !tipHi.trim() || !tipEn.trim()} onClick={() => void handleSaveTip()}>
            {t("interview.saveTipButton")}
          </Button>
        </Card>
      </div>
      {error ? <p role="alert" className="font-medium text-danger">{error}</p> : null}
      {tips.length > 0 ? (
        <Card>
          <CardTitle icon="check">{t("interview.savedTipsHeading")}</CardTitle>
          <ul className="grid gap-3 md:grid-cols-2">
            {tips.map((item) => (
              <li key={item.tipId} className="rounded-xl border border-line bg-bg p-4">
                <Badge tone="accent">{item.stepId}</Badge>
                <p className="mt-2 font-semibold">{item.hi}</p>
                <p className="text-sm text-ink-soft">{item.en}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </section>
  );
}
