"use client";

/**
 * Credential card page `/credentials/[id]` with QR code and supervisor revoke
 * (BUILD_PLAN 20.5 & 25.2, T-033).
 */
import { useCallback, useState } from "react";
import { useParams } from "next/navigation";

import { CredentialCertificate } from "@/components/credential/CredentialCertificate";
import { Seal } from "@/components/credential/Seal";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { getPublicCredential, revokeCredential } from "@/lib/api/endpoints";
import { useApiQuery } from "@/lib/api/useApiQuery";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

export default function CredentialCardPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const { t } = useT();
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
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <PageHeader
        icon="verify"
        title={t("credential.title")}
        subtitle={t("credential.subtitle")}
        chips={
          <Badge tone={status === "active" ? "ok" : "danger"} icon={status === "active" ? "check" : "x"} size="md">
            {status === "revoked" ? t("verify.status.revoked") : t("verify.status.active")}
          </Badge>
        }
        actions={<Seal ok={status === "active"} size={56} />}
      />
      <CredentialCertificate
        vc={vc}
        status={status}
        verifyUrl={verifyUrl}
        footer={
          <>
            <LinkButton href={`/verify/${id}`}>
              <Icon name="qr" size={18} />
              {t("verify.openVerifyPage")}
            </LinkButton>
            {canRevoke ? (
              <Button variant="danger" loading={revoking} onClick={() => void handleRevoke()}>
                {t("verify.revokeButton")}
              </Button>
            ) : null}
          </>
        }
      />
    </section>
  );
}
