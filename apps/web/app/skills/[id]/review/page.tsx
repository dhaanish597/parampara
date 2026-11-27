"use client";

/**
 * Supervisor Skill Graph review page `/skills/[id]/review` (BUILD_PLAN 25.2, T-024).
 * Pins lint and critic issues at top; disables Approve while lint issues exist.
 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { CompileRun, SkillGraph } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { approveCompileRun, getCompileRun, patchCompileDraft } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

function IssuesPanel({ run }: { run: CompileRun }) {
  const { t } = useT();
  const hasLint = run.lint_issues.length > 0;
  const hasCritic = run.critic_issues.length > 0;
  if (!hasLint && !hasCritic) {
    return (
      <p className="rounded-xl border border-ok bg-ok-soft px-3 py-2 text-sm text-ok">
        {t("review.noIssues")}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-warn bg-warn-soft p-3 text-xs">
      {hasLint ? (
        <div>
          <h2 className="font-semibold text-danger">{t("review.lintHeading")}</h2>
          <ul className="mt-1 list-disc pl-4">
            {run.lint_issues.map((li, i) => (
              <li key={`${li.path}-${i}`}>
                <span className="font-mono">{li.path}</span>: {li.message} ({li.code})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {hasCritic ? (
        <div>
          <h2 className="font-semibold">{t("review.criticHeading")}</h2>
          <ul className="mt-1 list-disc pl-4">
            {run.critic_issues.map((ci, i) => (
              <li key={`${ci.path}-${i}`}>
                <span className="font-mono">{ci.path}</span> [{ci.severity}]: {ci.fix}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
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
    try {
      const updated = await patchCompileDraft(api, runId, graph);
      setRun(updated);
      setGraph(updated.draft_graph);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(): Promise<void> {
    setBusy(true);
    try {
      const res = await approveCompileRun(api, runId);
      setApprovedVer(res.version);
    } finally {
      setBusy(false);
    }
  }

  const approveDisabled = busy || !graph || run.lint_issues.length > 0;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h1 font-semibold">{t("review.title")}</h1>
      {approvedVer !== null ? (
        <p className="rounded-xl border border-ok bg-ok-soft px-3 py-2 text-sm font-medium text-ok">
          {t("review.approvedBanner", { version: approvedVer })}
        </p>
      ) : null}
      <IssuesPanel run={run} />
      {graph ? (
        <div className="flex flex-col gap-3">
          {graph.steps.map((st, idx) => (
            <article key={st.id} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
              <header className="flex items-center justify-between text-sm font-semibold">
                <span>{st.id}: {st.title.hi}</span>
                <span className="text-xs text-ink-soft">{st.title.en}</span>
              </header>
              <textarea
                aria-label={`${st.id} hi`}
                value={st.instruction.hi}
                onChange={(e) => updateStep(idx, "hi", e.target.value)}
                rows={2}
                className="rounded-lg border border-line bg-bg p-2 text-sm"
              />
              <textarea
                aria-label={`${st.id} en`}
                value={st.instruction.en}
                onChange={(e) => updateStep(idx, "en", e.target.value)}
                rows={2}
                className="rounded-lg border border-line bg-bg p-2 text-xs text-ink-soft"
              />
            </article>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={busy || !graph} onClick={() => void handleSave()}>
          {t("review.saveDraft")}
        </Button>
        <Button disabled={approveDisabled} onClick={() => void handleApprove()}>
          {t("review.approveButton")}
        </Button>
      </div>
    </section>
  );
}
