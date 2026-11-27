"use client";

/**
 * Credential card page `/credentials/[id]` with QR code and supervisor revoke
 * (BUILD_PLAN 20.5 & 25.2, T-033).
 */
import Link from "next/link";
import { useCallback, useState } from "react";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";

import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getPublicCredential, revokeCredential } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

export default function CredentialCardPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const { t, locale } = useT();
  const { api, activeRole } = useAuth();
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(() => getPublicCredential(api, id), [api, id]);
  const { state, reload } = useApiQuery(load, id.length > 0);

  if (state.kind === "loading") return <LoadingState label="verify.loading" />;
  if (state.kind === "error") return <ErrorState error={state.error} onRetry={reload} />;
  if (!state.data) return <EmptyState label="error.notFound" />;

  const { vc, status } = state.data;
  const origin = typeof window !== "undefined" ? window.location.origin : process.env.NEXT_PUBLIC_WEB_ORIGIN || "";
  const verifyUrl = `${origin}/verify/${id}`;
  const canRevoke = (activeRole === "supervisor" || activeRole === "owner") && status === "active";

  async function handleRevoke(): Promise<void> {
    setRevoking(true);
    await revokeCredential(api, id).catch(() => undefined);
    setRevoking(false);
    reload();
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold">{pickText(vc.credentialSubject.skill.title, locale)}</h1>
        <span className={`rounded px-2 py-0.5 text-sm font-semibold ${status === "active" ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
          {status === "revoked" ? t("verify.status.revoked") : t("verify.status.active")}
        </span>
      </header>
      <p className="text-ink-soft">{vc.credentialSubject.name} · {vc.credentialSubject.org.name}</p>
      <div className="flex justify-center rounded-2xl bg-white p-4">
        <QRCodeSVG value={verifyUrl} size={180} />
      </div>
      <Link href={`/verify/${id}`} className="inline-flex min-h-touch items-center justify-center rounded-xl bg-accent px-4 py-2 font-medium text-white">
        {t("verify.openVerifyPage")}
      </Link>
      {canRevoke ? (
        <Button variant="secondary" disabled={revoking} onClick={() => void handleRevoke()}>
          {t("verify.revokeButton")}
        </Button>
      ) : null}
    </section>
  );
}
