import type { IconName } from "@/components/ui/Icon";
import type { MessageKey } from "@/lib/i18n/translate";
import type { MemberRole } from "@/lib/api/types";

/** Public sample credential used by "Verify a sample credential" links. */
export const SAMPLE_CREDENTIAL_ID = "70000000-0000-4000-8000-000000000001";

export interface NavItem {
  readonly href: string;
  readonly label: MessageKey;
  readonly blurb: MessageKey;
  readonly icon: IconName;
  readonly roles: readonly MemberRole[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/skills", label: "nav.skills", blurb: "journey.skills", icon: "skills", roles: ["trainee", "supervisor", "master", "owner"] },
  { href: "/capture", label: "nav.capture", blurb: "journey.capture", icon: "capture", roles: ["master"] },
  { href: "/wallet", label: "nav.wallet", blurb: "journey.wallet", icon: "wallet", roles: ["master", "trainee"] },
  { href: "/lab", label: "nav.lab", blurb: "journey.lab", icon: "lab", roles: ["lab_buyer", "owner"] },
  { href: "/dashboard", label: "nav.dashboard", blurb: "journey.dashboard", icon: "dashboard", roles: ["owner", "supervisor"] },
  { href: `/verify/${SAMPLE_CREDENTIAL_ID}`, label: "nav.verify", blurb: "journey.verify", icon: "verify", roles: [] },
];

/** Items for the active role come first; everything else stays one tap away. */
export function orderedNav(role: MemberRole | null): NavItem[] {
  const mine = NAV_ITEMS.filter((item) => role !== null && item.roles.includes(role));
  return [...mine, ...NAV_ITEMS.filter((item) => !mine.includes(item))];
}

export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const base = href.startsWith("/verify") ? "/verify" : href;
  return pathname === base || pathname.startsWith(`${base}/`);
}
