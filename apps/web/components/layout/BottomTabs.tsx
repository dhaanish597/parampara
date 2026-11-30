"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

import { Icon } from "../ui/Icon";
import { isActivePath, orderedNav } from "./navItems";

const MAX_TABS = 5;

/** Thumb-reach tab bar for phones; the role's own journeys come first. */
export function BottomTabs() {
  const { t } = useT();
  const { status, activeRole } = useAuth();
  const pathname = usePathname();
  if (status !== "signedIn") return null;
  const items = orderedNav(activeRole).slice(0, MAX_TABS);
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[0.8125rem] font-semibold ${active ? "text-accent" : "text-ink-soft"}`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-accent-soft" : ""}`}>
                  <Icon name={item.icon} size={20} />
                </span>
                <span className="max-w-full truncate">{t(item.label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
