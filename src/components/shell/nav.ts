import { CalendarDays, Contact, Home, Settings, UsersRound, Wallet, GraduationCap } from "lucide-react";
import type { NavKey } from "@/lib/permissions";

export const NAV: Record<NavKey, { href: string; label: "nav.home" | "nav.students" | "nav.groups" | "nav.finance" | "nav.leads" | "nav.team" | "nav.settings"; icon: typeof Home }> = {
  home: { href: "/app", label: "nav.home", icon: Home },
  students: { href: "/app/students", label: "nav.students", icon: GraduationCap },
  groups: { href: "/app/groups", label: "nav.groups", icon: CalendarDays },
  finance: { href: "/app/finance", label: "nav.finance", icon: Wallet },
  leads: { href: "/app/leads", label: "nav.leads", icon: Contact },
  team: { href: "/app/team", label: "nav.team", icon: UsersRound },
  settings: { href: "/app/settings", label: "nav.settings", icon: Settings },
};

export function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(href + "/");
}
