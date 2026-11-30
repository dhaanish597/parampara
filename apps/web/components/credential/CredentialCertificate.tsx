"use client";

import type { ProofOfSkillCredential } from "@parampara/contracts";
import type { ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";

import { useT } from "@/lib/i18n/I18nProvider";
import { pickText } from "@/lib/i18n/translate";

import { Badge } from "../ui/Badge";
import { Logo } from "../ui/Logo";

function Field({ label, children, mono = false }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className={`mt-0.5 break-words font-semibold ${mono ? "font-mono text-xs" : ""}`}>{children}</dd>
    </div>
  );
}

type Subject = ProofOfSkillCredential["credentialSubject"];

function CertificateBand({ sub, status }: { sub: Subject; status: string }) {
  const { t, locale } = useT();
  return (
    <header className="bg-lattice-light relative flex items-center gap-3 bg-accent-strong px-6 py-5 text-white sm:px-8">
      <Logo size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-white/75">{t("verify.certTitle")}</p>
        <h2 className="text-h1 !text-[1.625rem] text-balance">{pickText(sub.skill.title, locale)}</h2>
      </div>
      <Badge tone={status === "revoked" ? "danger" : "saffron"} size="md">
        {status === "revoked" ? t("verify.status.revoked") : t("verify.status.active")}
      </Badge>
    </header>
  );
}

function CertificateFields({ vc }: { vc: ProofOfSkillCredential }) {
  const { t, locale } = useT();
  const sub = vc.credentialSubject;
  const mastery = Math.round(sub.performance.mastery_min * 100);
  return (
    <dl className="grid content-start gap-5 sm:grid-cols-2">
      <Field label={t("verify.subject")}>{sub.name}</Field>
      <Field label={t("verify.skill")}>{pickText(sub.skill.title, locale)} · v{sub.skill.version}</Field>
      <Field label={t("verify.master")}>{sub.master.name}</Field>
      <Field label={t("verify.org")}>{sub.org.name}, {sub.org.city}</Field>
      <Field label={t("verify.performance")}>
        {t("verify.perfSummary", { runs: sub.performance.clean_runs, mastery })}
      </Field>
      <Field label={t("verify.masteryMin")}>
        <span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-surface-soft">
          <span className="block h-full rounded-full bg-ok" style={{ width: `${mastery}%` }} />
        </span>
      </Field>
      <Field label={t("verify.issuer")} mono>{vc.issuer.id}</Field>
      <Field label={t("verify.subjectId")} mono>{sub.id}</Field>
    </dl>
  );
}

/** The certificate itself: indigo band, subject, evidence of performance, QR to the public verify page. */
export function CredentialCertificate({
  vc,
  status,
  verifyUrl,
  footer,
}: {
  vc: ProofOfSkillCredential;
  status: string;
  verifyUrl: string;
  footer?: ReactNode;
}) {
  const { t } = useT();
  return (
    <article className="overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-lift">
      <CertificateBand sub={vc.credentialSubject} status={status} />
      <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[1fr_auto]">
        <CertificateFields vc={vc} />
        <div className="flex flex-col items-center gap-2 self-start rounded-2xl border border-line bg-white p-4">
          <QRCodeSVG value={verifyUrl} size={156} />
          <span className="text-sm font-medium text-ink-soft">{t("verify.scanToVerify")}</span>
        </div>
      </div>
      {footer ? <footer className="flex flex-wrap gap-3 border-t border-line bg-surface-soft px-6 py-4 sm:px-8">{footer}</footer> : null}
    </article>
  );
}
