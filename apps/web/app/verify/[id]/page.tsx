"use client";

/**
 * Public Proof-of-Skill verification page `/verify/[id]` (BUILD_PLAN 20.5, T-033).
 * No login required. Verifies the Ed25519 Data Integrity proof in the browser
 * and includes the one-tap tamper test button.
 */
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { ProofOfSkillCredential } from "@parampara/contracts";

import { CredentialCertificate } from "@/components/credential/CredentialCertificate";
import { Seal } from "@/components/credential/Seal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { useT } from "@/lib/i18n/I18nProvider";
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
  const verifyUrl = typeof window !== "undefined" ? window.location.href : "";
  const headline = ok ? t("verify.verified") : st.tampered ? t("verify.sealTampered") : t("verify.notVerified");

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <div
        role="status"
        className={`flex animate-rise items-center gap-5 rounded-[1.75rem] border p-6 sm:p-8 ${ok ? "border-ok/40 bg-ok-soft" : "border-danger/40 bg-danger-soft"}`}
      >
        <Seal ok={ok} size={88} />
        <div className="min-w-0">
          <h1 className={`text-h1 ${ok ? "text-ok" : "text-danger"}`}>{headline}</h1>
          <p className="mt-1 font-medium">
            {st.tampered ? t("verify.tamperFailed") : ok ? t("verify.sigValid") : t("verify.sigInvalid")}
          </p>
          <p className="mt-1 text-sm text-ink-soft">{t("verify.subtitle")}</p>
        </div>
      </div>
      <CredentialCertificate vc={st.vc} status={st.status ?? "active"} verifyUrl={verifyUrl} />
      <Card tone="soft" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-ink-soft">{t("verify.tamperHint")}</p>
        <Button variant="secondary" onClick={() => void runTamper()}>
          <Icon name="alert" size={18} />
          {t("verify.tamperButton")}
        </Button>
      </Card>
    </section>
  );
}
