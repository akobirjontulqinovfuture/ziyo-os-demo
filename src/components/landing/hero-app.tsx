"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, CircleCheck, ClipboardCheck, GraduationCap, Home, KanbanSquare, PhoneCall, RotateCcw, Search, Settings, Users, Wallet, Armchair, Plus } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { Burst } from "@/components/motion";
import type { Key } from "@/i18n/t";

// The landing hero: a working miniature of the real app with sample data (clearly labelled).
// It plays itself — a cursor taps each "Bugun" item — and stops the moment the visitor takes over.
const ITEMS: { key: string; title: Key; why: Key; cta: Key; tone: string; icon: typeof Wallet; done: Key }[] = [
  { key: "pay", title: "land.p.i1", why: "land.p.w1", cta: "land.p.c1", tone: "bg-danger-soft text-danger", icon: Wallet, done: "land.p.d1" },
  { key: "att", title: "land.p.i2", why: "land.p.w2", cta: "land.p.c2", tone: "bg-danger-soft text-danger", icon: ClipboardCheck, done: "land.p.d2" },
  { key: "lead", title: "land.p.i3", why: "land.p.w3", cta: "land.p.c3", tone: "bg-warn-soft text-warn", icon: PhoneCall, done: "land.p.d3" },
  { key: "seat", title: "land.p.i4", why: "land.p.w4", cta: "land.p.c4", tone: "bg-brand-soft text-brand-ink", icon: Armchair, done: "land.p.d4" },
];
const NAV: { icon: typeof Home; k: Key }[] = [
  { icon: Home, k: "nav.home" }, { icon: GraduationCap, k: "nav.students" }, { icon: CalendarDays, k: "nav.groups" },
  { icon: Wallet, k: "nav.finance" }, { icon: KanbanSquare, k: "nav.leads" }, { icon: Users, k: "nav.team" }, { icon: Settings, k: "nav.settings" },
];
const LESSONS = [
  { time: "14:00", name: "Westminster 4 (PMT)", n: "16/16", done: true },
  { time: "15:40", name: "Westminster 5", n: "0/9", done: false },
  { time: "17:20", name: "Westminster 6 (PMT)", n: "—", done: false },
];

export function HeroApp() {
  const { t } = useT();
  const [done, setDone] = useState<string[]>([]);
  const [cursor, setCursor] = useState<{ x: number; y: number; on: boolean; press: boolean }>({ x: 70, y: 86, on: false, press: false });
  const [auto, setAuto] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const btns = useRef<Record<string, HTMLButtonElement | null>>({});
  const visible = useRef(false);
  const left = ITEMS.filter((i) => !done.includes(i.key));
  const resolve = useCallback((k: string) => setDone((d) => (d.includes(k) ? d : [...d, k])), []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) queueMicrotask(() => setAuto(false));
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const next = ITEMS.find((i) => !done.includes(i.key));
    if (!next) {
      later(2800, () => { setCursor((c) => ({ ...c, on: false })); setDone([]); });
      return () => timers.forEach(clearTimeout);
    }
    later(done.length === 0 ? 1600 : 1100, () => {
      const b = btns.current[next.key], root = box.current;
      if (!b || !root || !visible.current) { setDone((d) => [...d]); return; }
      const r = b.getBoundingClientRect(), o = root.getBoundingClientRect();
      setCursor({ x: r.left - o.left + r.width * 0.55, y: r.top - o.top + r.height * 0.6, on: true, press: false });
      later(820, () => setCursor((c) => ({ ...c, press: true })));
      later(1000, () => { setCursor((c) => ({ ...c, press: false })); resolve(next.key); });
    });
    return () => timers.forEach(clearTimeout);
  }, [auto, done, resolve]);

  const takeOver = () => { if (auto) { setAuto(false); setCursor((c) => ({ ...c, on: false })); } };
  const debt = done.includes("pay") ? "1,2" : "4,8";

  return (
    <div ref={box} className="relative" onPointerDown={takeOver} onKeyDown={takeOver}>
      <div className="bezel">
        <div className="overflow-hidden rounded-[22px] bg-background ring-1 ring-border md:grid md:grid-cols-[196px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside className="hidden flex-col gap-1 border-r bg-surface/60 p-3 md:flex">
            <div className="mb-3 flex items-center gap-2 px-1.5 pt-1">
              <span className="grid size-7 place-items-center rounded-lg bg-ink"><span className="mt-1 block h-2 w-3.5 rounded-t-full border-[2.5px] border-b-0 border-brand" /></span>
              <span className="text-sm font-extrabold tracking-[-0.02em]">ziyo<span className="text-brand">.</span></span>
            </div>
            {NAV.map((n, i) => (
              <div key={n.k} className={cn("flex h-9 items-center gap-2.5 rounded-xl px-1.5 text-[12.5px] font-semibold", i === 0 ? "bg-surface shadow-soft ring-1 ring-black/[0.04]" : "text-foreground/60")}>
                <span className={cn("grid size-6 place-items-center rounded-lg", i === 0 ? "bg-brand text-brand-foreground" : "")}><n.icon className="size-[15px]" /></span>
                <span className="truncate">{t(n.k)}</span>
              </div>
            ))}
          </aside>
          <div className="min-w-0 p-3 sm:p-4">
            {/* Top bar */}
            <div className="flex items-center gap-2">
              <div className="flex h-9 flex-1 items-center gap-2 rounded-full border bg-surface px-3 text-[12px] text-muted-foreground"><Search className="size-3.5" /><span className="truncate">{t("search.placeholder")}</span></div>
              <span className="grid h-9 place-items-center rounded-full bg-brand px-3 text-[12px] font-bold text-brand-foreground"><Plus className="size-4" /></span>
            </div>
            {/* KPIs */}
            <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
              {(["land.p.k1", "land.p.k2", "land.p.k3", "land.p.k4"] as Key[]).map((k, i) => (
                <div key={k} className="rounded-2xl border border-black/[0.05] bg-surface px-3 py-2.5 shadow-soft dark:border-white/[0.06]">
                  <p className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-muted-foreground"><span className={cn("size-1.5 rounded-full", i === 1 ? "bg-brand" : i === 2 ? "bg-danger" : "bg-foreground/25")} />{t(k)}</p>
                  <p key={i === 2 ? debt : undefined} className={cn("num mt-1 text-[17px] font-extrabold tracking-[-0.03em]", i === 1 && "text-brand-ink", i === 2 && (done.includes("pay") ? "count-pop" : "text-danger"))}>
                    {i === 0 ? "148" : i === 1 ? "61,4 mln" : i === 2 ? debt + " mln" : "9"}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_200px]">
              {/* Bugun */}
              <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-soft dark:border-white/[0.06]">
                <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
                  <div>
                    <p className="font-heading text-[15px] font-extrabold tracking-[-0.02em]">{t("today.title")}</p>
                    <p className="text-[11px] text-muted-foreground">{t("land.p.sub")}</p>
                  </div>
                  <span key={left.length} className="count-pop num grid size-7 place-items-center rounded-full bg-ink text-xs font-extrabold text-surface" aria-live="polite">{left.length}</span>
                </div>
                <div className="mx-4 mb-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: (done.length / ITEMS.length) * 100 + "%" }} /></div>
                <ul className="px-2 pb-2">
                  {ITEMS.map((it) => {
                    const isDone = done.includes(it.key);
                    return (
                      <li key={it.key} className={cn("flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors duration-300", isDone && "bg-brand-soft/50")}>
                        <span className={cn("relative grid size-8 shrink-0 place-items-center rounded-[11px] transition-all duration-300", isDone ? "bg-brand text-brand-foreground" : it.tone)}>
                          {isDone ? <Check className="size-4" strokeWidth={3} /> : <it.icon className="size-4" />}
                          {isDone && <Burst />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className={cn("truncate text-[12.5px] leading-snug font-bold transition-colors duration-300", isDone && "text-muted-foreground line-through decoration-1")}>{t(it.title)}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{isDone ? t(it.done) : t(it.why)}</p>
                        </div>
                        {!isDone && (
                          <button ref={(el) => { btns.current[it.key] = el; }} type="button" onClick={() => { takeOver(); resolve(it.key); }}
                            className={cn("tap shrink-0 rounded-full bg-ink px-3 py-1.5 text-[11px] font-bold text-surface hover:bg-ink/85", cursor.press && cursor.on && left[0]?.key === it.key && "scale-95")}>
                            {t(it.cta)}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {left.length === 0 && (
                  <div className="rise mx-2 mb-2 flex items-center gap-2 rounded-xl bg-brand px-3 py-2.5 text-[12px] font-bold text-brand-foreground">
                    <CircleCheck className="size-4" /><span className="flex-1">{t("land.p.clear")}</span>
                    <button type="button" onClick={() => { takeOver(); setDone([]); }} className="tap inline-flex items-center gap-1"><RotateCcw className="size-3.5" />{t("land.p.again")}</button>
                  </div>
                )}
              </div>
              {/* Lessons today */}
              <div className="hidden rounded-2xl border border-black/[0.05] bg-surface p-3.5 shadow-soft lg:block dark:border-white/[0.06]">
                <p className="text-[12.5px] font-extrabold">{t("land.p.k4")}</p>
                <ul className="mt-2 grid gap-2">
                  {LESSONS.map((l, i) => {
                    const marked = l.done || (i === 1 && done.includes("att"));
                    return (
                      <li key={l.name} className="flex items-center gap-2.5 text-[11.5px]">
                        <span className="num w-9 font-bold">{l.time}</span>
                        <span className={cn("h-7 w-0.5 rounded-full transition-colors duration-300", marked ? "bg-brand" : "bg-border")} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span>
                        <span className={cn("num text-muted-foreground transition-colors", marked && i === 1 && "font-bold text-brand-ink")}>{i === 1 && marked ? "12/12" : l.n}</span>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 grid grid-cols-7 gap-1">
                  {Array.from({ length: 21 }, (_, i) => (
                    <span key={i} className={cn("aspect-square rounded-[5px]", [3, 9, 16].includes(i) ? "bg-danger/70" : [5, 12].includes(i) ? "bg-warn/70" : "bg-brand/75")} style={{ opacity: 0.35 + ((i * 37) % 60) / 100 }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Self-playing cursor */}
      <span aria-hidden className={cn("pointer-events-none absolute top-0 left-0 z-10 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]", cursor.on ? "opacity-100" : "opacity-0")}
        style={{ transform: "translate(" + cursor.x + "px," + cursor.y + "px)" }}>
        <span className={cn("absolute -top-3 -left-3 size-6 rounded-full bg-brand/40 transition-transform duration-200", cursor.press ? "scale-150 opacity-100" : "scale-0 opacity-0")} />
        <svg width="22" height="22" viewBox="0 0 24 24" className={cn("drop-shadow-md transition-transform duration-150", cursor.press && "scale-90")}><path d="M4 2l16 9.5-7 1.6-3.4 6.9z" fill="#111827" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </span>
      <p className="mt-4 text-center text-xs text-muted-foreground">{t("land.p.note")}</p>
    </div>
  );
}
