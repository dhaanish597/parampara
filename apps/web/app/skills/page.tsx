"use client";

/**
 * Exemplar page (BUILD_PLAN 31.4): data through the typed API client and useApiQuery,
 * every string through useT(), explicit loading, error, empty and signed-out states.
 */
import { useCallback } from "react";

import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { SkillCard } from "@/components/skills/SkillCard";
import { DemoTag, EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { listSkillVersions } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { primaryOrgId } from "@/lib/auth/roles";
import { useT } from "@/lib/i18n/I18nProvider";

export default function SkillsPage() {
  const { t } = useT();
  const { api, me, status, error: authError, retry } = useAuth();
  const orgId = primaryOrgId(me);
  const load = useCallback(() => listSkillVersions(api, orgId ?? ""), [api, orgId]);
  const signedIn = status === "signedIn";
  const { state, reload } = useApiQuery(load, signedIn && orgId !== null);

  const count = state.kind === "ready" ? state.data.length : 0;
  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        icon="skills"
        title={t("skills.title")}
        subtitle={t("skills.subtitle")}
        chips={
          <>
            <DemoTag />
            {signedIn && state.kind === "ready" ? <Badge tone="accent" size="md">{t("skills.count", { count })}</Badge> : null}
            <Badge tone="warn" icon="bolt" size="md">{t("safety.benchNeverPowered")}</Badge>
          </>
        }
      />
      {status === "signedOut" || status === "unavailable" ? <EmptyState icon="lock" label="skills.signInFirst" /> : null}
      {status === "error" ? <ErrorState error={authError} onRetry={retry} /> : null}
      {signedIn && orgId === null ? <EmptyState icon="users" label="skills.noOrg" /> : null}
      {signedIn && orgId !== null && state.kind === "loading" ? <LoadingState label="skills.loading" /> : null}
      {signedIn && state.kind === "error" ? <ErrorState error={state.error} onRetry={reload} /> : null}
      {signedIn && state.kind === "ready" && state.data.length === 0 ? <EmptyState icon="capture" label="skills.empty" /> : null}
      {signedIn && state.kind === "ready" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {state.data.map((skill) => <SkillCard key={skill.id} skill={skill} />)}
        </div>
      ) : null}
    </section>
  );
}
