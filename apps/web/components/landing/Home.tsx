"use client";

import Link from "next/link";

import { RoleSwitcher } from "@/components/layout/RoleSwitcher";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useT } from "@/lib/i18n/I18nProvider";

import { orderedNav } from "../layout/navItems";
import type { NavItem } from "../layout/navItems";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Icon } from "../ui/Icon";
import { PageHeader } from "../ui/PageHeader";

function JourneyCard({ item, featured }: { item: NavItem; featured: boolean }) {
  const { t } = useT();
  return (
    <Link href={item.href} className="group block rounded-[1.25rem]">
      <Card interactive tone={featured ? "default" : "soft"} className="flex h-full flex-col gap-3">
        <span className={`flex size-12 items-center justify-center rounded-2xl shadow-crisp ${featured ? "bg-accent text-white" : "bg-surface text-accent"}`}>
          <Icon name={item.icon} size={24} />
        </span>
        <h3 className="text-h2">{t(item.label)}</h3>
        <p className="flex-1 text-ink-soft">{t(item.blurb)}</p>
        <span className="flex items-center gap-1 font-semibold text-accent">
          <Icon name="arrow" size={18} className="transition-transform group-hover:translate-x-1" />
        </span>
      </Card>
    </Link>
  );
}

export function Home() {
  const { t } = useT();
  const { me, activeRole } = useAuth();
  const items = orderedNav(activeRole);
  const mine = items.filter((i) => activeRole !== null && i.roles.includes(activeRole));
  const rest = items.filter((i) => !mine.includes(i));
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="spark"
        title={t("home.title")}
        subtitle={t("home.subtitle")}
        chips={<Badge tone="accent" icon="users" size="md">{t("landing.loggedInAs", { name: me?.profile.display_name ?? "" })}</Badge>}
      />
      <RoleSwitcher />
      {mine.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-h2">{t("journey.forYou")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((item) => <JourneyCard key={item.href} item={item} featured />)}
          </div>
        </section>
      ) : null}
      <section className="flex flex-col gap-4">
        <h2 className="text-h2">{t("journey.more")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((item) => <JourneyCard key={item.href} item={item} featured={false} />)}
        </div>
      </section>
    </div>
  );
}
