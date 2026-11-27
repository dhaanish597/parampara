/** Typed calls per route. */
import type {
  Calibration,
  SessionStartRequest,
  SessionStartResponse,
  SessionSummary,
  StepEvent,
  VerifierVerdict,
  VerifyRequest,
} from "@parampara/contracts";
import { unwrap } from "./client";
import type { ApiClient } from "./client";
import type { Me, SkillVersionSummary } from "./types";

export interface SessionDetail {
  session_id: string;
  skill_version_id: string;
  trainee_user_id: string;
  mode: string;
  status: string;
  summary: SessionSummary | null;
  events: StepEvent[];
}

export async function getMe(api: ApiClient): Promise<Me> {
  return unwrap(await api.GET("/v1/me")) as unknown as Me;
}

export async function joinDemo(api: ApiClient): Promise<void> {
  unwrap(await api.POST("/v1/demo/join"));
}

export async function listSkillVersions(api: ApiClient, orgId: string): Promise<SkillVersionSummary[]> {
  const res = await api.GET("/v1/skill-versions", { params: { query: { org_id: orgId } } });
  return (unwrap(res) as unknown as { items: SkillVersionSummary[] }).items;
}

export async function startSession(
  api: ApiClient,
  body: SessionStartRequest,
): Promise<SessionStartResponse> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST("/v1/sessions", { body })) as SessionStartResponse;
}

export async function refreshLiveToken(
  api: ApiClient,
  sessionId: string,
  resumptionHandle: string | null,
): Promise<{ ephemeral_token: string; model: string; expires_at: string }> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(
    await raw.POST(`/v1/sessions/${sessionId}/live-token`, {
      body: { resumption_handle: resumptionHandle },
    }),
  ) as { ephemeral_token: string; model: string; expires_at: string };
}

export async function saveCalibration(
  api: ApiClient,
  sessionId: string,
  body: Calibration,
): Promise<void> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  unwrap(await raw.POST(`/v1/sessions/${sessionId}/calibration`, { body }));
}

export async function appendSessionEvents(
  api: ApiClient,
  sessionId: string,
  events: readonly StepEvent[],
): Promise<void> {
  if (events.length === 0) return;
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  unwrap(await raw.POST(`/v1/sessions/${sessionId}/events`, { body: { events } }));
}

export async function verifySessionStep(
  api: ApiClient,
  sessionId: string,
  body: VerifyRequest,
): Promise<VerifierVerdict> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST(`/v1/sessions/${sessionId}/verify`, { body })) as VerifierVerdict;
}

export async function completeSession(
  api: ApiClient,
  sessionId: string,
  body: { status: "completed" | "aborted"; coach: "live" | "scripted"; edge_fps: number | null },
): Promise<SessionSummary> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST(`/v1/sessions/${sessionId}/complete`, { body })) as SessionSummary;
}

export async function getSession(api: ApiClient, sessionId: string): Promise<SessionDetail> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET(`/v1/sessions/${sessionId}`)) as SessionDetail;
}

export interface CredentialRecord {
  id: string;
  status: string;
  vc: import("@parampara/contracts").ProofOfSkillCredential;
}

export async function issueCredential(
  api: ApiClient,
  body: { user_id: string; skill_version_id: string },
): Promise<CredentialRecord> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST("/v1/credentials", { body })) as CredentialRecord;
}

export async function getPublicCredential(
  api: ApiClient,
  credentialId: string,
): Promise<CredentialRecord> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET(`/v1/credentials/${credentialId}`)) as CredentialRecord;
}

export async function revokeCredential(
  api: ApiClient,
  credentialId: string,
): Promise<CredentialRecord> {
  const raw = api as unknown as { POST: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST(`/v1/credentials/${credentialId}/revoke`)) as CredentialRecord;
}

export async function createClip(
  api: ApiClient,
  body: { kind: "demo" | "session"; mime: string; org_id: string },
): Promise<{ clip_id: string; signed_url: string; expires_at: string }> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST("/v1/clips", { body })) as {
    clip_id: string;
    signed_url: string;
    expires_at: string;
  };
}

export async function finalizeClip(
  api: ApiClient,
  clipId: string,
  body: { blurred: boolean; duration_ms: number; width: number; height: number; fps: number },
): Promise<void> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  unwrap(await raw.POST(`/v1/clips/${clipId}/finalize`, { body }));
}

export async function createSkill(
  api: ApiClient,
  body: { org_id: string; slug: string },
): Promise<{ id: string; org_id: string; slug: string }> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST("/v1/skills", { body })) as {
    id: string;
    org_id: string;
    slug: string;
  };
}

export async function startCompile(
  api: ApiClient,
  skillId: string,
  sourceClipId: string,
): Promise<import("@parampara/contracts").CompileRun> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(
    await raw.POST(`/v1/skills/${skillId}/compile`, { body: { source_clip_id: sourceClipId } }),
  ) as import("@parampara/contracts").CompileRun;
}

export async function getCompileRun(
  api: ApiClient,
  runId: string,
): Promise<import("@parampara/contracts").CompileRun> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET(`/v1/compile-runs/${runId}`)) as import("@parampara/contracts").CompileRun;
}

export async function patchCompileDraft(
  api: ApiClient,
  runId: string,
  graph: import("@parampara/contracts").SkillGraph,
): Promise<import("@parampara/contracts").CompileRun> {
  const raw = api as unknown as { PATCH: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(
    await raw.PATCH(`/v1/compile-runs/${runId}/draft`, { body: { graph } }),
  ) as import("@parampara/contracts").CompileRun;
}

export async function approveCompileRun(
  api: ApiClient,
  runId: string,
): Promise<{ skill_version_id: string; version: number; status: string }> {
  const raw = api as unknown as { POST: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST(`/v1/compile-runs/${runId}/approve`)) as {
    skill_version_id: string;
    version: number;
    status: string;
  };
}

export async function startInterview(
  api: ApiClient,
  skillVersionId: string,
): Promise<{ ephemeral_token: string; model: string; config: Record<string, unknown>; expires_at: string }> {
  const raw = api as unknown as { POST: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST(`/v1/skill-versions/${skillVersionId}/interview`)) as {
    ephemeral_token: string;
    model: string;
    config: Record<string, unknown>;
    expires_at: string;
  };
}

export async function saveInterviewTip(
  api: ApiClient,
  skillVersionId: string,
  body: { step_id: string; text: { hi: string; en: string } },
): Promise<{ saved: boolean; tip_id: string; graph: import("@parampara/contracts").SkillGraph }> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(
    await raw.POST(`/v1/skill-versions/${skillVersionId}/tips`, { body }),
  ) as { saved: boolean; tip_id: string; graph: import("@parampara/contracts").SkillGraph };
}

export interface MyConsentsData {
  records: import("@parampara/contracts").ConsentRecord[];
  effective_by_clip: Record<string, string[]>;
}

export interface VerifyChainData {
  ok: boolean;
  length: number;
  head_hash: string;
  first_bad_seq: number | null;
}

export interface EarningsData {
  total_paise: number;
  events: import("@parampara/contracts").RoyaltyEvent[];
}

export async function getMyConsents(api: ApiClient): Promise<MyConsentsData> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET("/v1/consents/me")) as MyConsentsData;
}

export async function createConsent(
  api: ApiClient,
  body: import("@parampara/contracts").ConsentRequest,
): Promise<import("@parampara/contracts").ConsentRecord> {
  const raw = api as unknown as { POST: (p: string, o: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.POST("/v1/consents", { body })) as import("@parampara/contracts").ConsentRecord;
}

export async function verifyConsentChain(api: ApiClient): Promise<VerifyChainData> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET("/v1/consents/verify-chain")) as VerifyChainData;
}

export async function getMyEarnings(api: ApiClient): Promise<EarningsData> {
  const raw = api as unknown as { GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }> };
  return unwrap(await raw.GET("/v1/earnings/me")) as EarningsData;
}
