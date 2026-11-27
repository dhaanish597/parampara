"use client";

/**
 * Public Proof-of-Skill verification page `/verify/[id]` (BUILD_PLAN 20.5, T-033).
 * No login required. Verifies the Ed25519 Data Integrity proof in the browser
 * and includes the one-tap tamper test button.
 */
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { ProofOfSkillCredential } from "@parampara/contracts";

import { Button } from "@/components/ui/Button";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";
import { tamperCleanRuns, verifyCredential } from "@/lib/vc/verify";

interface VerifyState {
  kind: "loading" | "ready" | "error";
  vc?: ProofOfSkillCredential;
  status?: string;
  verified?: boolean;
  tampered?: boolean;
  pubKey?: string;
}

async function fetchAndVerify(id: string): Promise<VerifyState> {
  const apiBase = (process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000").replace(/\/$/, "");
  const [credResp, didResp] = await Promise.all([
    fetch(`${apiBase}/v1/credentials/${id}`),
    fetch("/.well-known/did.json").catch(() => fetch(`${apiBase}/.well-known/did.json`)),
  ]);
  if (!credResp.ok || !didResp.ok) return { kind: "error" };
  const cred = (await credResp.json()) as { status: string; vc: ProofOfSkillCredential };
  const did = (await didResp.json()) as { verificationMethod?: Array<{ publicKeyMultibase?: string }> };
  const pubKey = did.verificationMethod?.[0]?.publicKeyMultibase ?? "";
  const verified = pubKey
    ? await verifyCredential(cred.vc as unknown as Record<string, unknown>, pubKey)
    : false;
  return { kind: "ready", vc: cred.vc, status: cred.status, verified, tampered: false, pubKey };
}

function CredentialDetails({ vc, status }: { vc: ProofOfSkillCredential; status: string }) {
  const { t, locale } = useT();
  const sub = vc.credentialSubject;
  return (
    <dl className="grid grid-cols-1 gap-2 rounded-2xl border border-line bg-surface p-4 text-sm">
      <div><dt className="text-ink-soft">{t("verify.subject")}</dt><dd className="font-medium">{sub.name} ({sub.id})</dd></div>
      <div><dt className="text-ink-soft">{t("verify.skill")}</dt><dd className="font-medium">{pickText(sub.skill.title, locale)} · v{sub.skill.version}</dd></div>
      <div><dt className="text-ink-soft">{t("verify.master")}</dt><dd className="font-medium">{sub.master.name}</dd></div>
      <div><dt className="text-ink-soft">{t("verify.org")}</dt><dd className="font-medium">{sub.org.name}, {sub.org.city}</dd></div>
      <div><dt className="text-ink-soft">{t("verify.performance")}</dt><dd className="font-medium">{t("verify.perfSummary", { runs: sub.performance.clean_runs, mastery: Math.round(sub.performance.mastery_min * 100) })}</dd></div>
      <div><dt className="text-ink-soft">{t("verify.issuer")}</dt><dd className="font-mono text-xs">{vc.issuer.id}</dd></div>
      <div><dt className="text-ink-soft">{t("verify.statusLabel")}</dt><dd className="font-semibold">{status === "revoked" ? t("verify.status.revoked") : t("verify.status.active")}</dd></div>
    </dl>
  );
}

export default function VerifyCredentialPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
  const [st, setSt] = useState<VerifyState>({ kind: "loading" });

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchAndVerify(id)
      .then((res) => { if (active) setSt(res); })
      .catch(() => { if (active) setSt({ kind: "error" }); });
    return () => { active = false; };
  }, [id]);

  async function runTamper(): Promise<void> {
    if (!st.vc || !st.pubKey) return;
    const mutated = tamperCleanRuns(st.vc);
    const ok = await verifyCredential(mutated as unknown as Record<string, unknown>, st.pubKey);
    setSt({ ...st, vc: mutated, verified: ok, tampered: true });
  }

  if (st.kind === "loading") return <LoadingState label="verify.loading" />;
  if (st.kind === "error" || !st.vc) return <EmptyState label="error.notFound" />;
  const ok = Boolean(st.verified) && st.status === "active";

  return (
    <section className="flex flex-col gap-4">
      <div role="status" className={`rounded-2xl border p-4 text-center ${ok ? "border-ok bg-ok-soft text-ok" : "border-danger bg-danger-soft text-danger"}`}>
        <h1 className="text-h1 font-bold">{ok ? t("verify.verified") : t("verify.notVerified")}</h1>
        {st.tampered ? <p className="mt-1 text-sm font-medium">{t("verify.tamperFailed")}</p> : null}
      </div>
      <CredentialDetails vc={st.vc} status={st.status ?? "active"} />
      <Button variant="secondary" onClick={() => void runTamper()}>{t("verify.tamperButton")}</Button>
    </section>
  );
}
