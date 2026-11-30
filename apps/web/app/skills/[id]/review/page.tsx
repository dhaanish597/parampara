"use client";

/**
 * Supervisor Skill Graph review page `/skills/[id]/review` (BUILD_PLAN 25.2, T-024).
 * Pins lint and critic issues at top; disables Approve while lint issues exist.
 */
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import type { CompileRun, SkillGraph } from "@parampara/contracts";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { approveCompileRun, getCompileRun, patchCompileDraft } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

function IssueList({ title, danger, rows }: { title: string; danger?: boolean; rows: { key: string; node: ReactNode }[] }) {
  return (
    <div>
      <h2 className={`flex items-center gap-2 text-h3 ${danger ? "text-danger" : ""}`}>
        {danger ? <Icon name="alert" size={18} /> : null}
        {title}
      </h2>
      <ul className="mt-2 list-disc pl-5">
        {rows.map((r) => <li key={r.key}>{r.node}</li>)}
      </ul>
    </div>
  );
}

function IssuesPanel({ run }: { run: CompileRun }) {
  const { t } = useT();
  if (run.lint_issues.length === 0 && run.critic_issues.length === 0) {
    return (
      <Card tone="ok" className="flex items-center gap-3 !py-4 font-semibold text-ok">
        <Icon name="check" />
        {t("review.noIssues")}
      </Card>
    );
  }
  const lint = run.lint_issues.map((li, i) => ({
    key: `${li.path}-${i}`,
    node: <><span className="font-mono">{li.path}</span>: {li.message} ({li.code})</>,
  }));
  const critic = run.critic_issues.map((ci, i) => ({
    key: `${ci.path}-${i}`,
    node: <><span className="font-mono">{ci.path}</span> [{ci.severity}]: {ci.fix}</>,
  }));
  return (
    <Card tone="saffron" className="flex flex-col gap-4 text-sm">
      {lint.length > 0 ? <IssueList danger title={t("review.lintHeading")} rows={lint} /> : null}
      {critic.length > 0 ? <IssueList title={t("review.criticHeading")} rows={critic} /> : null}
    </Card>
  );
}

export default function SkillReviewPage() {
  const params = useParams<{ id: string }>();
  const runId = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const { api } = useAuth();
  const load = useCallback(() => getCompileRun(api, runId), [api, runId]);
  const { state, reload } = useApiQuery(load, runId.length > 0);
  const [run, setRun] = useState<CompileRun | null>(null);
  const [graph, setGraph] = useState<SkillGraph | null>(null);
  const [busy, setBusy] = useState(false);
  const [approvedVer, setApprovedVer] = useState<number | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const loadedData = state.kind === "ready" ? state.data : null;
  useEffect(() => {
    if (loadedData && run === null) {
      setRun(loadedData);
      setGraph(loadedData.draft_graph);
    }
  }, [loadedData, run]);

  if (state.kind === "loading") return <LoadingState label="review.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!run) return <EmptyState label="error.notFound" />;

  function updateStep(index: number, field: "hi" | "en", value: string): void {
    if (!graph) return;
    const nextSteps = graph.steps.map((st, idx) =>
      idx === index ? { ...st, instruction: { ...st.instruction, [field]: value } } : st,
    ) as SkillGraph["steps"];
    setGraph({ ...graph, steps: nextSteps });
  }

  async function handleSave(): Promise<void> {
    if (!graph) return;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await patchCompileDraft(api, runId, graph);
      setRun(updated);
      setGraph(updated.draft_graph);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      const res = await approveCompileRun(api, runId);
      setApprovedVer(res.version);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  const approveDisabled = busy || !graph || run.lint_issues.length > 0;

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon="skills"
        title={t("review.title")}
        subtitle={t("review.subtitle")}
        chips={graph ? <Badge tone="accent" icon="skills" size="md">{t("skills.steps", { count: graph.steps.length })}</Badge> : null}
      />
      {actionError !== null ? <ErrorState error={actionError} /> : null}
      {approvedVer !== null ? (
        <Card tone="ok" role="status" className="flex items-center gap-3 !py-4 font-semibold text-ok">
          <Icon name="check" />
          {t("review.approvedBanner", { version: approvedVer })}
        </Card>
      ) : null}
      <IssuesPanel run={run} />
      {graph ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {graph.steps.map((st, idx) => (
            <Card as="article" key={st.id} className="flex flex-col gap-3">
              <header className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft font-mono text-sm text-accent-strong">{st.id}</span>
                  {st.title.hi}
                </span>
                <span className="text-sm text-ink-soft">{st.title.en}</span>
              </header>
              <textarea
                aria-label={`${st.id} hi`}
                value={st.instruction.hi}
                onChange={(e) => updateStep(idx, "hi", e.target.value)}
                rows={2}
                className="rounded-xl border border-line bg-bg p-3"
              />
              <textarea
                aria-label={`${st.id} en`}
                value={st.instruction.en}
                onChange={(e) => updateStep(idx, "en", e.target.value)}
                rows={2}
                className="rounded-xl border border-line bg-bg p-3 text-sm text-ink-soft"
              />
            </Card>
          ))}
        </div>
      ) : null}
      <div className="sticky bottom-20 flex flex-wrap gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-lift backdrop-blur lg:bottom-4">
        <Button variant="secondary" loading={busy} disabled={!graph} onClick={() => void handleSave()}>
          {t("review.saveDraft")}
        </Button>
        <Button disabled={approveDisabled} onClick={() => void handleApprove()}>
          <Icon name="check" size={18} />
          {t("review.approveButton")}
        </Button>
      </div>
    </section>
  );
}
