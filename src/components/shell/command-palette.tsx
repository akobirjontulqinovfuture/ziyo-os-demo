"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Command as Cmdk } from "cmdk";
import { ArrowRight, Contact, CornerDownLeft, GraduationCap, Receipt, Search, UserRound, UsersRound, CalendarDays } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import type { NavKey, QuickAction } from "@/lib/permissions";
import { can } from "@/lib/permissions";
import { searchAll, type SearchHit } from "@/server/actions/search";
import { useQuick, QUICK_META } from "@/components/quick/quick-provider";
import { NAV } from "./nav";
import { formatUZS } from "@/lib/money";
import { formatPhone } from "@/lib/validation";

// Extra words so "to'lov", "оплата" or "payment" all find "Accept payment", whatever the UI language.
const ACTION_WORDS: Record<QuickAction, string> = {
  student: "o'quvchi qo'shish yangi talaba ученик добавить student add new",
  payment: "to'lov qabul qilish pul tolov kassa оплата платеж принять payment pay accept cash",
  group: "guruh yaratish ochish группа создать group create",
  lead: "mijoz lid qo'shish клиент лид заявка lead client",
  expense: "xarajat chiqim расход затраты expense cost",
};

const ICON: Record<SearchHit["type"], typeof Search> = { student: GraduationCap, group: CalendarDays, teacher: UserRound, payment: Receipt, lead: Contact };

export function CommandPalette({ open, onOpenChange, nav, quick, perms }: { open: boolean; onOpenChange: (o: boolean) => void; nav: NavKey[]; quick: QuickAction[]; perms: string[] }) {
  const { t } = useT();
  const router = useRouter();
  const { open: openQuick } = useQuick();
  const [value, setValue] = useState("");
  const [rawHits, setHits] = useState<SearchHit[]>([]);
  const hits = useMemo(() => (value.trim().length < 2 ? [] : rawHits), [value, rawHits]);
  const [pending, start] = useTransition();

  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) { setSeenOpen(open); if (!open) { setValue(""); setHits([]); } }
  useEffect(() => {
    if (value.trim().length < 2) return;
    const id = setTimeout(() => start(async () => setHits(await searchAll(value))), 150);
    return () => clearTimeout(id);
  }, [value]);

  const run = (fn: () => void) => { onOpenChange(false); setTimeout(fn, 10); };
  const groups = useMemo(() => {
    const m = new Map<SearchHit["type"], SearchHit[]>();
    for (const h of hits) m.set(h.type, [...(m.get(h.type) ?? []), h]);
    return [...m.entries()];
  }, [hits]);
  const extraPages = [
    can(perms, "finance.view") || can(perms, "payments.read") ? { key: "debtors", label: t("search.debtors"), href: "/app/finance?tab=debtors", words: "qarzdorlar долги должники debtors" } : null,
    { key: "today", label: t("search.todaySchedule"), href: "/app/groups?view=day", words: "bugungi darslar jadval расписание сегодня schedule today" },
    can(perms, "finance.view") ? { key: "payroll", label: t("search.payroll"), href: "/app/team?tab=payroll", words: "ish haqi oylik зарплата payroll salary" } : null,
    can(perms, "students.write") ? { key: "import", label: t("search.import"), href: "/app/settings?tab=import", words: "excel import yuklash импорт" } : null,
  ].filter((x): x is { key: string; label: string; href: string; words: string } => !!x);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[12vh] max-w-[calc(100%-1.5rem)] translate-y-0 gap-0 overflow-hidden rounded-[24px] border-0 p-0 shadow-[0_40px_90px_-30px_rgb(17_24_39/0.55)] ring-1 ring-black/[0.06] sm:max-w-[620px] dark:ring-white/[0.08] max-sm:sheet-up max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:rounded-t-[24px] max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]">
        <span aria-hidden className="mx-auto mt-2.5 block h-1 w-10 rounded-full bg-foreground/15 sm:hidden" />
        <DialogTitle className="sr-only">{t("search.open")}</DialogTitle>
        <Cmdk label={t("search.open")} shouldFilter loop className="flex flex-col">
          <div className="flex items-center gap-3 border-b px-5">
            <Search className="size-5 shrink-0 text-brand-ink" />
            <Cmdk.Input value={value} onValueChange={setValue} autoFocus placeholder={t("search.inputPh")} className="h-16 w-full bg-transparent text-[17px] font-medium outline-none placeholder:text-muted-foreground" />
            {pending ? <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden /> : <kbd className="shrink-0 rounded-md border bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground max-sm:hidden">Esc</kbd>}
          </div>
          <Cmdk.List className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
            <Cmdk.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">{pending ? t("common.searching") : t("search.empty")}</Cmdk.Empty>
            {quick.length > 0 && (
              <Cmdk.Group heading={t("search.actions")} className="text-xs font-bold text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {quick.map((k) => {
                  const m = QUICK_META[k];
                  return (
                    <Item key={k} value={"action " + t(m.label) + " " + ACTION_WORDS[k]} onSelect={() => run(() => openQuick(k))}>
                      <Tile brand><m.icon className="size-4" /></Tile> <span className="font-semibold">{t(m.label)}</span>
                      <CornerDownLeft className="ml-auto size-3.5 opacity-0 group-data-[selected=true]:opacity-60" />
                    </Item>
                  );
                })}
              </Cmdk.Group>
            )}
            {groups.map(([type, list]) => (
              <Cmdk.Group key={type} heading={t(("search.type." + type) as "search.type.student")} className="text-xs font-bold text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {list.map((h) => {
                  const Icon = ICON[h.type];
                  return (
                    <Item key={h.type + h.id} value={h.type + " " + h.title + " " + h.sub + " " + value} onSelect={() => run(() => router.push(h.href))}>
                      <Tile><Icon className="size-4" /></Tile>
                      <span className="truncate font-semibold">{h.title}</span>
                      <span className="num ml-auto shrink-0 truncate text-xs text-muted-foreground">{h.type === "payment" ? formatUZS(Number(h.sub)) : h.type === "student" || h.type === "lead" ? formatPhone(h.sub) : h.sub}</span>
                    </Item>
                  );
                })}
              </Cmdk.Group>
            ))}
            <Cmdk.Group heading={t("search.pages")} className="text-xs font-bold text-muted-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
              {nav.map((k) => {
                const n = NAV[k];
                return (
                  <Item key={k} value={"page " + t(n.label) + " " + k} onSelect={() => run(() => router.push(n.href))}>
                    <Tile><n.icon className="size-4" /></Tile> {t(n.label)} <ArrowRight className="ml-auto size-3.5 opacity-40" />
                  </Item>
                );
              })}
              {extraPages.map((p) => (
                <Item key={p.key} value={"page " + p.label + " " + p.words} onSelect={() => run(() => router.push(p.href))}>
                  <Tile><UsersRound className="size-4" /></Tile> {p.label} <ArrowRight className="ml-auto size-3.5 opacity-40" />
                </Item>
              ))}
            </Cmdk.Group>
          </Cmdk.List>
          <div className="hidden items-center gap-4 border-t px-4 py-2.5 text-[11px] font-medium text-muted-foreground sm:flex">
            <span><kbd className="rounded border bg-muted px-1">↑↓</kbd> {t("search.kbdMove")}</span>
            <span><kbd className="rounded border bg-muted px-1">Enter</kbd> {t("search.kbdOpen")}</span>
            <span><kbd className="rounded border bg-muted px-1">Esc</kbd> {t("search.kbdClose")}</span>
          </div>
        </Cmdk>
      </DialogContent>
    </Dialog>
  );
}

function Item({ children, value, onSelect }: { children: React.ReactNode; value: string; onSelect: () => void }) {
  return (
    <Cmdk.Item value={value} onSelect={onSelect} className="group relative flex h-12 cursor-pointer items-center gap-3 rounded-[14px] px-2.5 text-[14px] font-medium text-foreground transition-colors duration-150 data-[selected=true]:bg-brand-soft/70 data-[selected=true]:text-foreground">
      <span aria-hidden className="absolute top-2.5 bottom-2.5 left-0 w-[3px] scale-y-0 rounded-full bg-brand transition-transform duration-200 group-data-[selected=true]:scale-y-100" />
      {children}
    </Cmdk.Item>
  );
}

function Tile({ children, brand }: { children: React.ReactNode; brand?: boolean }) {
  return (
    <span className={"grid size-8 shrink-0 place-items-center rounded-[10px] transition-all duration-200 group-data-[selected=true]:scale-105 group-data-[selected=true]:bg-brand group-data-[selected=true]:text-brand-foreground " + (brand ? "bg-brand-soft text-brand-ink" : "bg-muted text-muted-foreground")}>
      {children}
    </span>
  );
}
