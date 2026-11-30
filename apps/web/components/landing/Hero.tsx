"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

import { SAMPLE_CREDENTIAL_ID } from "../layout/navItems";
import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { ErrorState } from "../ui/States";
import { Icon } from "../ui/Icon";
import { CoachMock } from "./CoachMock";

function JudgeEntry() {
  const { t } = useT();
  const { status, tryAsJudge, error, retry } = useAuth();
  if (status === "unavailable") return <p className="font-medium text-danger">{t("error.authUnavailable")}</p>;
  if (status === "error") return <ErrorState error={error} onRetry={retry} />;
  const busy = status === "signingIn" || status === "loading";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button size="lg" loading={status === "signingIn"} disabled={busy} onClick={() => void tryAsJudge()}>
          {status === "signingIn" ? t("landing.signingIn") : t("landing.tryJudge")}
          {status === "signingIn" ? null : <Icon name="arrow" size={20} />}
        </Button>
        <LinkButton href={`/verify/${SAMPLE_CREDENTIAL_ID}`} variant="secondary" size="lg">
          <Icon name="verify" size={20} />
          {t("landing.verifySample")}
        </LinkButton>
      </div>
      <p className="text-sm text-ink-soft">{t("landing.judgeNote")}</p>
      {error ? <ErrorState error={error} /> : null}
    </div>
  );
}

export function Hero() {
  const { t } = useT();
  return (
    <section className="bg-wash relative overflow-hidden rounded-[2rem] border border-line bg-surface">
      <div aria-hidden="true" className="bg-lattice pointer-events-none absolute inset-0 [mask-image:linear-gradient(100deg,transparent_35%,black)]" />
      <div className="relative grid items-center gap-10 px-5 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
        <div className="flex animate-rise flex-col items-start gap-6">
          <Badge tone="saffron" icon="spark" size="md">{t("landing.heroBadge")}</Badge>
          <h1 className="text-hero text-balance">{t("landing.heroTitle")}</h1>
          <p className="max-w-xl text-lg text-ink-soft">{t("landing.heroLead")}</p>
          <JudgeEntry />
          <Badge tone="warn" icon="bolt" size="md">{t("safety.benchNeverPowered")}</Badge>
        </div>
        <CoachMock />
      </div>
    </section>
  );
}
