"use client";

import type { ConsentRequest } from "@parampara/contracts";

import { useT } from "@/lib/i18n/I18nProvider";

import { Button } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { Icon } from "../ui/Icon";

export type Scope = ConsentRequest["scopes"][number];
export const ALL_SCOPES: readonly Scope[] = [
  "train_own_org",
  "train_other_employers",
  "robotics_research",
  "robotics_commercial",
];

const NOTICE_HI =
  "आपका वीडियो शुरू में निजी रहता है और चेहरा धुंधला होता है। आप कभी भी अपनी सहमति वापस ले सकते हैं।";

function speakHindiNotice(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(NOTICE_HI);
  utter.lang = "hi-IN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

export interface ConsentFormProps {
  compAnswer: "yes" | "no" | null;
  onAnswer: (answer: "yes" | "no") => void;
  selectedScopes: readonly Scope[];
  onToggleScope: (scope: Scope) => void;
  targetId: string;
  onTargetChange: (value: string) => void;
  canGrant: boolean;
  busy: boolean;
  onGrant: () => void;
  error: string | null;
}

function ScopeToggle({ scope, checked, onToggle }: { scope: Scope; checked: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border border-line bg-bg px-4 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
      <input type="checkbox" checked={checked} onChange={onToggle} className="peer sr-only" />
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      <span className="font-medium">{t(`wallet.scope.${scope}`)}</span>
    </label>
  );
}

function Comprehension({ answer, onAnswer }: { answer: "yes" | "no" | null; onAnswer: (a: "yes" | "no") => void }) {
  const { t } = useT();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-semibold">{t("wallet.compQuestion")}</legend>
      <div className="flex gap-3">
        <Button variant={answer === "yes" ? "primary" : "secondary"} onClick={() => onAnswer("yes")} className="flex-1 sm:min-w-28 sm:flex-none">
          {t("wallet.yes")}
        </Button>
        <Button variant={answer === "no" ? "primary" : "secondary"} onClick={() => onAnswer("no")} className="flex-1 sm:min-w-28 sm:flex-none">
          {t("wallet.no")}
        </Button>
      </div>
    </fieldset>
  );
}

function NoticeTitle() {
  const { t } = useT();
  return (
    <CardTitle
      icon="lock"
      action={
        <Button variant="secondary" size="sm" onClick={speakHindiNotice}>
          <Icon name="mic" size={16} />
          {t("wallet.playNotice")}
        </Button>
      }
    >
      {t("wallet.noticeHeading")}
    </CardTitle>
  );
}

export function ConsentForm(props: ConsentFormProps) {
  const { t } = useT();
  const { selectedScopes, onToggleScope, targetId, onTargetChange } = props;
  return (
    <Card className="flex flex-col gap-5">
      <NoticeTitle />
      <p className="rounded-xl bg-saffron-soft px-4 py-3 text-saffron-strong">{t("wallet.unlearnNote")}</p>
      <Comprehension answer={props.compAnswer} onAnswer={props.onAnswer} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink-soft">{t("wallet.targetLabel")}</span>
        <input
          value={targetId}
          onChange={(e) => onTargetChange(e.target.value)}
          className="min-h-touch rounded-xl border border-line bg-bg px-4 font-mono text-sm"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        {ALL_SCOPES.map((sc) => (
          <ScopeToggle key={sc} scope={sc} checked={selectedScopes.includes(sc)} onToggle={() => onToggleScope(sc)} />
        ))}
      </div>
      <Button size="lg" loading={props.busy} disabled={!props.canGrant} onClick={props.onGrant}>
        <Icon name="check" size={20} />
        {t("wallet.grantButton")}
      </Button>
      {props.error ? <p role="alert" className="text-sm font-medium text-danger">{props.error}</p> : null}
    </Card>
  );
}
