"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Logo } from "../ui/Logo";
import { isActivePath, orderedNav } from "./navItems";

function DesktopNav() {
  const { t } = useT();
  const { status, activeRole } = useAuth();
  const pathname = usePathname();
  if (status !== "signedIn") return null;
  return (
    <nav aria-label={t("nav.label")} className="mx-4 hidden items-center gap-1 lg:flex">
      {orderedNav(activeRole).map((item) => {
        const active = isActivePath(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors ${active ? "bg-accent text-white" : "text-ink-soft hover:bg-accent-soft hover:text-accent-strong"}`}
          >
            <Icon name={item.icon} size={16} />
            {t(item.label)}
          </Link>
        );
      })}
    </nav>
  );
}

function HeaderActions({ traceOpen, onToggleTrace }: { traceOpen: boolean; onToggleTrace: () => void }) {
  const { t, locale, setLocale } = useT();
  const { status, signOut } = useAuth();
  return (
    <div className="ml-auto flex items-center gap-1">
      {status === "signedIn" ? (
        <Button variant="ghost" size="sm" onClick={onToggleTrace} aria-expanded={traceOpen} aria-controls="trace-drawer">
          <Icon name="activity" size={18} />
          <span className="sr-only sm:not-sr-only">{t("header.trace")}</span>
        </Button>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        lang={locale === "hi" ? "en" : "hi"}
        title={t("header.languageLabel")}
        aria-label={t("header.languageLabel")}
        onClick={() => setLocale(locale === "hi" ? "en" : "hi")}
      >
        <Icon name="globe" size={16} />
        {t("header.language")}
      </Button>
      {status === "signedIn" ? (
        <Button variant="ghost" size="sm" onClick={() => void signOut()} className="hidden sm:inline-flex">
          {t("header.signOut")}
        </Button>
      ) : null}
    </div>
  );
}

export function AppHeader({ traceOpen, onToggleTrace }: { traceOpen: boolean; onToggleTrace: () => void }) {
  const { t } = useT();
  const { activeRole } = useAuth();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="flex min-h-touch items-center gap-2.5 rounded-xl">
          <Logo size={34} />
          <span className="text-h2 font-bold text-accent-strong">{t("app.name")}</span>
        </Link>
        {activeRole ? (
          <Badge tone="saffron" icon="users" className="ml-1 hidden sm:inline-flex">
            {t("roles.active", { role: t(`roles.${activeRole}`) })}
          </Badge>
        ) : null}
        <DesktopNav />
        <HeaderActions traceOpen={traceOpen} onToggleTrace={onToggleTrace} />
      </div>
    </header>
  );
}
