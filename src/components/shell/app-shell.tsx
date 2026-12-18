"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, Moon, Plus, Search, Sun, Monitor, ChevronsUpDown, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuGroup } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { LocaleSwitch } from "@/components/locale-switch";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { NavKey, QuickAction, RoleKey } from "@/lib/permissions";
import type { Options } from "@/server/options";
import { signOut } from "@/server/actions/auth";
import { toast } from "sonner";
import { resetDemoData } from "@/lib/db";
import { RotateCcw } from "lucide-react";
import { switchOrg } from "@/server/actions/org";
import { NAV, isActive } from "./nav";
import { QuickProvider, useQuick, QUICK_META } from "@/components/quick/quick-provider";
import dynamic from "next/dynamic";
// Ctrl+K palette (cmdk) is fetched on first open only.
const loadPalette = () => import("./command-palette").then((m) => m.CommandPalette);
const CommandPalette = dynamic(loadPalette, { ssr: false });

type Props = {
  nav: NavKey[];
  quick: QuickAction[];
  perms: string[];
  user: { name: string; email: string | null; role: RoleKey };
  org: { id: string; name: string; isDemo: boolean; onboardingStep: number };
  orgs: { id: string; name: string }[];
  options: Options;
  telegram: boolean;
  children: React.ReactNode;
};

export function AppShell(props: Props) {
  return (
    <QuickProvider options={props.options} allowed={props.quick}>
      <Shell {...props} />
    </QuickProvider>
  );
}

function Shell({ nav, quick, perms, user, org, orgs, children }: Props) {
  const { t } = useT();
  const pathname = usePathname();
  const sp = useSearchParams();
  // Re-run the entrance only when the view changes (route, tab, view or filter), never while typing a search.
  const viewKey = pathname + "|" + (sp.get("tab") ?? "") + "|" + (sp.get("view") ?? "") + "|" + (sp.get("f") ?? "");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteSeen, setPaletteSeen] = useState(false);
  if (paletteOpen && !paletteSeen) setPaletteSeen(true);
  // Warm the palette in the background after first paint, so Ctrl+K opens instantly; mount it hidden.
  useEffect(() => { const id = setTimeout(() => { loadPalette().then(() => setPaletteSeen(true)); }, 0); return () => clearTimeout(id); }, []);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement)?.isContentEditable)) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) { setSeenPath(pathname); setMoreOpen(false); }

  const mobileMain: NavKey[] = nav.filter((k) => k !== "settings" && k !== "team").slice(0, 4);
  const mobileMore = nav.filter((k) => !mobileMain.includes(k));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[252px_minmax(0,1fr)] lg:bg-[#eceff3] dark:lg:bg-[#090b0e]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-surface">{t("a11y.skip")}</a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col px-3 py-5 lg:flex">
        <Link href="/app" className="px-2 py-1"><Logo /></Link>
        <OrgSwitcher org={org} orgs={orgs} />
        <nav className="mt-4 grid gap-1" aria-label={t("a11y.mainNav")}>
          {nav.map((k) => {
            const item = NAV[k];
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={k}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "nav-item tap group relative flex h-11 items-center gap-3 rounded-2xl px-2 text-[14px] font-semibold",
                  active ? "bg-surface text-foreground shadow-soft ring-1 ring-black/[0.04] dark:ring-white/[0.06]" : "text-foreground/65 hover:bg-surface/60 hover:text-foreground",
                )}
              >
                <span className={cn("grid size-7 place-items-center rounded-[10px] transition-all duration-300", active ? "bg-brand text-brand-foreground shadow-[0_4px_10px_-4px_rgb(16_185_129/0.7)]" : "text-muted-foreground group-hover:bg-muted group-hover:text-foreground")}>
                  <item.icon className="size-[17px]" strokeWidth={2.2} />
                </span>
                {t(item.label)}
                {active && <span aria-hidden className="ml-auto mr-1 size-1.5 rounded-full bg-brand" />}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto grid gap-2">
          <UserMenu user={user} />
        </div>
      </aside>

      <div className="min-w-0 lg:my-2 lg:mr-2 lg:min-h-[calc(100dvh-16px)] lg:rounded-[28px] lg:bg-background lg:shadow-[0_1px_2px_rgb(17_24_39/0.04),0_20px_50px_-30px_rgb(17_24_39/0.25)] lg:ring-1 lg:ring-border">
        {org.isDemo && (
          <div className="flex items-center justify-center gap-2 border-b px-4 py-1.5 text-center text-[12px] font-semibold text-muted-foreground lg:rounded-t-[28px]"><span className="size-1.5 shrink-0 animate-pulse rounded-full bg-brand" aria-hidden />{t("demo.banner")}</div>
        )}
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 lg:bg-transparent lg:backdrop-blur-none">
          <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 md:h-16 md:px-8">
            <Link href="/app" className="lg:hidden" aria-label="ZIYO OS"><Logo compact /></Link>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="tap flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border bg-surface px-4 text-left text-sm text-muted-foreground shadow-soft hover:border-foreground/20 md:max-w-md"
            >
              <Search className="size-4 shrink-0" />
              <span className="sr-only">{t("search.open")}:</span>
              <span className="truncate">{t("search.placeholder")}</span>
              <kbd className="ml-auto hidden rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold sm:inline">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-2">
              {quick.length > 0 && <QuickMenu quick={quick} />}
              <div className="lg:hidden"><UserMenu user={user} compact /></div>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-[1240px] px-4 pt-4 pb-28 md:px-8 md:pt-6 lg:pb-12">
          {/* Re-keyed on every route so each page enters with the same staggered rise. */}
          <div key={viewKey} className="stagger">{children}</div>
        </main>
      </div>

      {/* Mobile docked tab bar: 44px+ touch targets, short labels so 360px phones never collide */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.08] bg-surface/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(17_24_39/0.12)] backdrop-blur-xl lg:hidden dark:border-white/[0.08]" aria-label={t("a11y.mainNav")}>
        <div className="mx-auto grid max-w-lg px-1" style={{ gridTemplateColumns: "repeat(" + (mobileMain.length + (mobileMore.length ? 1 : 0)) + ", minmax(0, 1fr))" }}>
          {mobileMain.map((k) => {
            const item = NAV[k];
            const active = isActive(pathname, item.href);
            const full = t(item.label);
            const short = full.split(" ")[0];
            return (
              <Link key={k} href={item.href} aria-label={full} aria-current={active ? "page" : undefined} className={cn("tap flex h-16 min-w-0 w-full flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-semibold", active ? "text-foreground" : "text-muted-foreground")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-all duration-200", active ? "scale-105 bg-brand text-brand-foreground shadow-[0_4px_12px_-4px_rgb(16_185_129/0.75)]" : "")}>
                  <item.icon className="size-[19px]" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className="max-w-full truncate leading-none">{short}</span>
              </Link>
            );
          })}
          {mobileMore.length > 0 && (
            <button type="button" onClick={() => setMoreOpen(true)} aria-label={t("nav.more")} className={cn("tap flex h-16 min-w-0 w-full flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-semibold", mobileMore.some((k) => isActive(pathname, NAV[k].href)) ? "text-foreground" : "text-muted-foreground")}>
              <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-all duration-200", mobileMore.some((k) => isActive(pathname, NAV[k].href)) && "bg-brand text-brand-foreground shadow-[0_4px_12px_-4px_rgb(16_185_129/0.75)]")}><Menu className="size-[19px]" /></span>
              <span className="max-w-full truncate leading-none">{t("nav.more")}</span>
            </button>
          )}
        </div>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-[24px] pb-[calc(env(safe-area-inset-bottom)+18px)]">
          <span aria-hidden className="mx-auto mt-2.5 block h-1 w-10 rounded-full bg-foreground/15" />
          <SheetTitle className="px-5 pt-3 pb-2 font-heading text-lg font-extrabold tracking-[-0.02em]">{t("nav.more")}</SheetTitle>
          <div className="grid gap-1 px-3 pb-2">
            {mobileMore.map((k) => {
              const item = NAV[k];
              const active = isActive(pathname, item.href);
              return (
                <Link key={k} href={item.href} onClick={() => setMoreOpen(false)} className={cn("tap flex h-12 items-center gap-3 rounded-xl px-3 font-semibold", active ? "bg-brand-soft text-brand-ink" : "hover:bg-muted")}>
                  <span className={cn("grid size-8 place-items-center rounded-lg", active ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground")}>
                    <item.icon className="size-[18px]" />
                  </span>
                  {t(item.label)}
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      {paletteSeen && <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nav={nav} quick={quick} perms={perms} />}
    </div>
  );
}

function QuickMenu({ quick }: { quick: QuickAction[] }) {
  const { t } = useT();
  const { open } = useQuick();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="brand" className="h-11 gap-1.5 px-3.5 md:px-5" aria-label={t("quick.add")} />}>
        <Plus className="size-[18px]" strokeWidth={2.6} />
        <span className="hidden md:inline">{t("quick.add")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        {quick.map((k) => {
          const m = QUICK_META[k];
          return (
            <DropdownMenuItem key={k} onClick={() => open(k)} className="h-11 gap-3 rounded-lg px-2.5 text-[14px] font-semibold">
              <span className="grid size-8 place-items-center rounded-lg bg-muted"><m.icon className="size-4" /></span>
              {t(m.label)}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function OrgSwitcher({ org, orgs }: { org: Props["org"]; orgs: Props["orgs"] }) {
  const { t } = useT();
  if (orgs.length < 2) return <div className="mt-4 truncate rounded-[10px] bg-muted px-3 py-2 text-[13px] font-bold" title={org.name}>{org.name}</div>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="tap mt-4 flex h-10 w-full items-center gap-2 rounded-[10px] bg-muted px-3 text-left text-[13px] font-bold">
        <span className="truncate">{org.name}</span>
        <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("org.switch")}</DropdownMenuLabel>
          {orgs.map((o) => (
            <DropdownMenuItem key={o.id} onClick={() => switchOrg(o.id)} className="gap-2">
              <span className="truncate">{o.name}</span>
              {o.id === org.id && <Check className="ml-auto size-4" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ user, compact }: { user: Props["user"]; compact?: boolean }) {
  const { t } = useT();
  const { theme, setTheme } = useTheme();
  const initials = user.name.split(/[\s@]+/).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn("tap flex items-center gap-2.5 rounded-[10px] text-left hover:bg-muted", compact ? "size-10 justify-center" : "h-12 w-full px-2")}
      >
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-surface">{initials}</span>
        <span className="sr-only">{t("user.menu")}</span>
        {!compact && (
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-bold">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{t(("role." + user.role) as "role.director")}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "end" : "start"} side={compact ? "bottom" : "top"} className="w-64 p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <div className="px-2 py-1.5"><LocaleSwitch className="w-full justify-between" /></div>
        <div className="grid grid-cols-3 gap-1 px-2 py-1.5" role="group" aria-label={t("theme.label")}>
          {([["light", Sun], ["dark", Moon], ["system", Monitor]] as const).map(([k, Icon]) => (
            <button key={k} type="button" onClick={() => setTheme(k)} aria-pressed={theme === k} className={cn("tap flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold", theme === k ? "border-ink bg-ink text-surface" : "hover:bg-muted")}>
              <Icon className="size-3.5" /> {t(("theme." + k) as "theme.light")}
            </button>
          ))}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={async () => { toast(t("demo.resetting")); await resetDemoData(); location.reload(); }} className="h-10 gap-2 font-semibold">
          <RotateCcw className="size-4" /> {t("demo.reset")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => signOut()} className="h-10 gap-2 font-semibold text-danger">
          <LogOut className="size-4" /> {t("auth.signout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
