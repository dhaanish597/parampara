"use client";

/**
 * Voice-only tacit knowledge interview page `/skills/[id]/interview` (BUILD_PLAN 15 & 25.2, T-028).
 */
import { useState } from "react";
import { useParams } from "next/navigation";

import { Button } from "@/components/ui/Button";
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
    <section className="flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold">{t("interview.title")}</h1>
        {active ? (
          <span className="rounded bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok">
            {t("interview.activeBadge")}
          </span>
        ) : null}
      </header>
      <Button disabled={busy || active} onClick={() => void handleStart()}>
        {t("interview.startButton")}
      </Button>
      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">{t("interview.stepLabel")}</span>
          <input
            value={stepId}
            onChange={(e) => setStepId(e.target.value)}
            className="rounded-lg border border-line bg-bg px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">{t("interview.tipHiLabel")}</span>
          <textarea
            value={tipHi}
            onChange={(e) => setTipHi(e.target.value)}
            rows={2}
            className="rounded-lg border border-line bg-bg p-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">{t("interview.tipEnLabel")}</span>
          <textarea
            value={tipEn}
            onChange={(e) => setTipEn(e.target.value)}
            rows={2}
            className="rounded-lg border border-line bg-bg p-2"
          />
        </label>
        <Button variant="secondary" disabled={busy || !tipHi.trim() || !tipEn.trim()} onClick={() => void handleSaveTip()}>
          {t("interview.saveTipButton")}
        </Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {tips.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">{t("interview.savedTipsHeading")}</h2>
          {tips.map((item) => (
            <div key={item.tipId} className="rounded-xl border border-line bg-surface p-3 text-sm">
              <span className="font-mono text-xs text-ink-soft">{item.stepId}</span>
              <p className="font-medium">{item.hi}</p>
              <p className="text-xs text-ink-soft">{item.en}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
