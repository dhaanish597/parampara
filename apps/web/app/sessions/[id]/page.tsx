"use client";

/**
 * Session summary and replay markers page `/sessions/[id]` (BUILD_PLAN 25.2, T-037).
 */
import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { EventMarkers, MasteryBars, StepOutcomesList } from "@/components/session/SessionParts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getSession, issueCredential } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

export default function SessionSummaryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const { api, activeRole } = useAuth();
  const [certifying, setCertifying] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  const load = useCallback(() => getSession(api, id), [api, id]);
  const { state, reload } = useApiQuery(load, id.length > 0);

  if (state.kind === "loading") return <LoadingState label="session.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="error.notFound" />;

  const detail = state.data;
  const summary = detail.summary;
  const canCertify =
    Boolean(summary?.credential_eligible) &&
    (activeRole === "supervisor" || activeRole === "owner");

  async function handleCertify(): Promise<void> {
    setCertifying(true);
    setCertError(null);
    try {
      const cred = await issueCredential(api, {
        user_id: detail.trainee_user_id,
        skill_version_id: detail.skill_version_id,
      });
      router.push(`/credentials/${cred.id}`);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : t("error.generic"));
      setCertifying(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="coach"
        title={t("session.title")}
        subtitle={t("session.subtitle")}
        chips={
          summary ? (
            <>
              <Badge tone={summary.clean_run ? "ok" : "warn"} icon={summary.clean_run ? "check" : "alert"} size="md">
                {summary.clean_run ? t("session.cleanRun") : t("session.needsPractice")}
              </Badge>
              <Badge tone="accent" icon="arrow" size="md">{t("session.nextMode", { mode: summary.next_mode })}</Badge>
            </>
          ) : null
        }
      />
      {canCertify ? (
        <Card tone="saffron" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-3 font-semibold">
            <Icon name="verify" size={24} />
            {t("session.certifyHint")}
          </p>
          <Button loading={certifying} onClick={() => void handleCertify()}>
            {certifying ? t("session.certifying") : t("session.certifyButton")}
          </Button>
          {certError ? <p className="text-sm text-danger">{certError}</p> : null}
        </Card>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          {summary ? <StepOutcomesList summary={summary} /> : null}
          {summary ? <MasteryBars mastery={summary.mastery} /> : null}
        </div>
        <EventMarkers events={detail.events} />
      </div>
    </section>
  );
}
