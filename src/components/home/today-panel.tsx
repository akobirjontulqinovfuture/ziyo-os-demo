"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Burst } from "@/components/motion";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Armchair, CalendarX2, ChevronDown, CircleCheck, ClipboardCheck, Clock3, HeartPulse, PhoneCall, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/kit";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { formatUZS } from "@/lib/money";
import type { ActionItem } from "@/lib/engine";
import { snoozeAction, unsnoozeAction } from "@/server/actions/settings";
import { useQuick } from "@/components/quick/quick-provider";
import type { Key } from "@/i18n/t";

const TILE: Record<number, string> = { 3: "bg-danger-soft text-danger", 2: "bg-warn-soft text-warn", 1: "bg-brand-soft text-brand-ink" };
const ICON = { overdue: Wallet, attendance: ClipboardCheck, leads: PhoneCall, seats: Armchair, conflict: CalendarX2, risk: HeartPulse } as const;

/** Today's highest item count, kept per day in localStorage so the ring shows real progress across reloads. */
function usePeak(count: number) {
  const [peak, setPeak] = useState(count);
  const [burst, setBurst] = useState(0);
  const prev = useRef(count);
  if (count > peak) setPeak(count);
  useEffect(() => {
    const key = "ziyo_peak_" + new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tashkent" });
    const stored = Number(localStorage.getItem(key) || 0);
    const next = Math.max(stored, count);
    localStorage.setItem(key, String(next));
    const fell = count < prev.current;
    prev.current = count;
    queueMicrotask(() => { setPeak((p) => Math.max(p, next)); if (fell) setBurst((b) => b + 1); });
  }, [count]);
  return { peak, burst };
}

function Ring({ left, peak, burst }: { left: number; peak: number; burst: number }) {
  const R = 17, C = 2 * Math.PI * R;
  const done = peak > 0 ? (peak - left) / peak : 1;
  return (
    <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-muted/60 sm:bg-transparent" aria-hidden>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={R} fill="none" stroke="currentColor" strokeWidth="4" className="text-foreground/20" />
        <circle cx="22" cy="22" r={R} fill="none" stroke="var(--brand)" strokeWidth="4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - done)} className="ring-progress" />
      </svg>
      <span key={left} className="count-pop num text-sm font-extrabold">{left}</span>
      {burst > 0 && <Burst key={burst} />}
    </span>
  );
}

export function TodayPanel({ items }: { items: ActionItem[] }) {
  const { t } = useT();
  const { peak, burst } = usePeak(items.length);
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex items-end justify-between gap-3 border-b px-5 pt-5 pb-4">
        <div>
          <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em]">{t("today.title")}</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{t("today.sub")}</p>
        </div>
        <div className="flex items-center gap-3">
          {peak > 0 && <span className="num text-right text-[11px] leading-tight font-semibold whitespace-nowrap text-muted-foreground sm:text-xs"><span className="block text-[13px] font-extrabold text-foreground sm:text-[15px]">{peak - items.length} / {peak}</span><span className="hidden sm:inline">{t("common.doneBurst")}</span></span>}
          <Ring left={items.length} peak={peak} burst={burst} />
        </div>
      </div>
      {items.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><CircleCheck className="size-6" /></span>
          <p className="mt-3 font-bold">{t("today.clear")}</p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">{t("today.clearSub")}</p>
        </div>
      ) : (
        <ul className="py-1.5">
          {items.map((it, i) => <Row key={it.key} item={it} index={i} />)}
        </ul>
      )}
    </Card>
  );
}

function Row({ item, index }: { item: ActionItem; index: number }) {
  const { t } = useT();
  const router = useRouter();
  const { open, allowed } = useQuick();
  const [expanded, setExpanded] = useState(false);
  const [pending, start] = useTransition();
  const [fired, setFired] = useState(false);
  const p: Record<string, string | number> = { ...item.params };
  if (typeof p.total === "number") p.total = formatUZS(p.total);
  if (typeof p.debt === "number") p.debt = formatUZS(p.debt);
  const base = "engine." + item.kind;
  const many = item.params.many === 1;
  const why = t((base + (many ? ".whyMany" : ".why" + (item.kind === "risk" && Number(item.params.debt) > 0 ? "Debt" : ""))) as Key, p);

  const act = () => {
    const a = item.action;
    if (a.type === "payment" && allowed.includes("payment")) open("payment", { studentId: a.studentId });
    else if (a.type === "attendance") router.push(item.items[0]?.href ?? "/app/groups");
    else if (a.type === "link") router.push(a.href);
    else router.push("/app/finance?tab=debtors");
  };
  const snooze = () =>
    start(async () => {
      const r = await snoozeAction(item.key);
      if (r.ok) {
        setFired(true);
        toast(t("today.snoozed"), { cancel: { label: t("common.undo"), onClick: async () => { await unsnoozeAction(item.key); router.refresh(); } } });
        await new Promise((res) => setTimeout(res, 420));
        router.refresh();
      }
    });

  const RAIL: Record<number, string> = { 3: "bg-danger/85", 2: "bg-warn/85", 1: "bg-brand" };
  return (
    <li className={cn("rise relative px-2.5 py-1 transition-opacity duration-300 sm:px-3", pending && "opacity-50")} style={{ animationDelay: 50 + index * 35 + "ms" }}>
      <div className={cn("relative flex flex-col gap-3 rounded-2xl border border-transparent py-3 pr-3 pl-4 transition-all duration-200 hover:border-black/[0.06] hover:bg-muted/55 sm:flex-row sm:items-start dark:hover:border-white/[0.06]", index === 0 && "border-black/[0.05] bg-muted/40 dark:border-white/[0.05]")}>
        <span aria-hidden className={cn("absolute top-3 bottom-3 left-1.5 w-[3px] rounded-full", RAIL[item.severity] ?? "bg-transparent")} />
        <div className="flex min-w-0 flex-1 items-start gap-3">
        {(() => { const Icon = ICON[item.kind]; return <span aria-hidden className={cn("relative mt-0.5 grid size-9 shrink-0 place-items-center rounded-[12px] transition-colors duration-300 sm:size-10 sm:rounded-[14px]", fired ? "bg-brand text-brand-foreground" : TILE[item.severity])}>{fired ? <CircleCheck className="size-[18px]" /> : <Icon className="size-[18px]" strokeWidth={2.2} />}{fired && <Burst />}</span>; })()}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug font-bold">{t((base + (many ? ".titleMany" : ".title")) as Key, p)}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{why}</p>
          {item.items.length > 0 && (
            <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground">
              <ChevronDown className={cn("size-3.5 transition-transform duration-200", expanded && "rotate-180")} />
              {t(expanded ? "today.hide" : "today.show", { n: item.items.length })}
            </button>
          )}
          {expanded && (
            <ul className="rise mt-2 grid gap-1">
              {item.items.map((x) => (
                <li key={x.id}>
                  {x.href ? (
                    <Link href={x.href} className="tap flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-muted">
                      <span className="truncate font-semibold">{x.label}</span>
                      {x.detail && <span className="num ml-auto shrink-0 text-xs text-muted-foreground">{item.kind === "overdue" ? formatUZS(Number(x.detail)) : item.kind === "risk" ? t("engine.risk.absentN", { n: x.detail }) : item.kind === "seats" ? t("engine.seats.freeOf", { n: x.detail }) : x.detail}</span>}
                    </Link>
                  ) : (
                    <span className="flex items-center gap-2 px-2 py-1.5 text-[13px]"><span className="font-semibold">{x.label}</span><span className="ml-auto text-xs text-muted-foreground">{x.detail}</span></span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 max-sm:pl-12">
          <Button onClick={act} size="sm" className="h-10 flex-1 px-4 sm:h-9 sm:flex-none sm:px-3.5">{t((base + (many ? ".ctaMany" : ".cta")) as Key)}</Button>
          <Button onClick={snooze} variant="ghost" size="icon-sm" className="size-10 shrink-0 sm:size-9" aria-label={t("today.later")} title={t("today.later")}>
            <Clock3 className="size-4" />
          </Button>
        </div>
      </div>
    </li>
  );
}

