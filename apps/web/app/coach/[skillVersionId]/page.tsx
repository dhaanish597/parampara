"use client";

/**
 * Coach page route `/coach/[skillVersionId]` (BUILD_PLAN 25.2 & 25.3, T-015).
 */
import { useCallback } from "react";
import { useParams } from "next/navigation";

import { CoachWorkspace } from "@/components/coach/CoachWorkspace";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { startSession } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function CoachPage() {
  const params = useParams<{ skillVersionId: string }>();
  const skillVersionId = typeof params?.skillVersionId === "string" ? params.skillVersionId : "";
  const { api, status, error: authError, retry } = useAuth();
  const signedIn = status === "signedIn";

  const load = useCallback(
    () =>
      startSession(api, {
        skill_version_id: skillVersionId,
        device: {
          ua: typeof navigator !== "undefined" ? navigator.userAgent : "web",
          w: typeof window !== "undefined" ? window.innerWidth : 390,
          h: typeof window !== "undefined" ? window.innerHeight : 844,
        },
      }),
    [api, skillVersionId],
  );

  const { state, reload } = useApiQuery(load, signedIn && skillVersionId.length > 0);

  if (status === "signedOut" || status === "unavailable") {
    return <EmptyState label="skills.signInFirst" />;
  }
  if (status === "error") return <ErrorState error={authError} onRetry={retry} />;
  if (state.kind === "loading") return <LoadingState label="coach.starting" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  return <CoachWorkspace api={api} session={state.data} />;
}
