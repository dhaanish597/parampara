"use client";

/**
 * Factory Command Centre `/dashboard` (BUILD_PLAN 24 & 25.2, T-045).
 * Displays learning status, time to competency, step hotspots, credentials,
 * data earnings, and agent activity. Never scores or ranks individual workers.
 */
import { useCallback } from "react";

import {
  CompetencyPanel,
  CredentialsPanel,
  HotspotsPanel,
  SkillMatrixPanel,
} from "@/components/dashboard/Panels";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getOrgDashboard } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { primaryOrgId } from "@/lib/auth/roles";
import { useT } from "@/lib/i18n/I18nProvider";

export default function DashboardPage() {
  const { t } = useT();
  const { api, me } = useAuth();
  const orgId = primaryOrgId(me);
  const load = useCallback(() => getOrgDashboard(api, orgId ?? ""), [api, orgId]);
  const { state, reload } = useApiQuery(load, orgId !== null);

  if (orgId === null) return <EmptyState icon="users" label="skills.noOrg" />;
  if (state.kind === "loading") return <LoadingState label="skills.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState icon="dashboard" label="dashboard.noData" />;

  const d = state.data;

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="dashboard"
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
        chips={
          <>
            <Badge tone="ok" icon="eye" size="md">{t("dashboard.learningOnly")}</Badge>
            <Badge tone="saffron" icon="alert" size="md">{t("wallet.testBadge")}</Badge>
          </>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Stat
          icon="rupee"
          tone="saffron"
          label={t("dashboard.dataEarnings")}
          value={`₹${(d.data_earnings.worker_paise / 100).toFixed(2)}`}
          hint={`${d.data_earnings.licences_count} licences`}
        />
        <Stat
          icon="activity"
          label={t("dashboard.agentActivity")}
          value={`${d.agent_activity.calls} calls`}
          hint={`$${Number(d.agent_activity.cost_usd).toFixed(4)}`}
        />
      </div>
      <SkillMatrixPanel rows={d.skill_matrix} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <HotspotsPanel rows={d.step_hotspots} />
        <CompetencyPanel rows={d.time_to_competency} />
      </div>
      <CredentialsPanel rows={d.credentials} />
    </section>
  );
}
