"use client";
import { useState } from "react";
import { Check, CircleCheck, RotateCcw } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { Key } from "@/i18n/t";

// A working miniature of the real "Bugun" panel. Sample data, clearly labelled; buttons really resolve items.
const ITEMS: { key: string; title: Key; why: Key; cta: Key; bar: string; done: Key }[] = [
  { key: "pay", title: "land.p.i1", why: "land.p.w1", cta: "land.p.c1", bar: "bg-danger", done: "land.p.d1" },
  { key: "att", title: "land.p.i2", why: "land.p.w2", cta: "land.p.c2", bar: "bg-danger", done: "land.p.d2" },
  { key: "lead", title: "land.p.i3", why: "land.p.w3", cta: "land.p.c3", bar: "bg-warn", done: "land.p.d3" },
  { key: "seat", title: "land.p.i4", why: "land.p.w4", cta: "land.p.c4", bar: "bg-brand", done: "land.p.d4" },
];

export function HeroPreview() {
  const { t } = useT();
  const [done, setDone] = useState<string[]>([]);
  const left = ITEMS.filter((i) => !done.includes(i.key));
  return (
    <div className="relative">
      <div className="overflow-hidden rounded-[20px] border bg-surface shadow-lift">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="size-2.5 rounded-full bg-muted-foreground/25" /><span className="size-2.5 rounded-full bg-muted-foreground/25" /><span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="ml-2 text-xs font-semibold text-muted-foreground">{t("land.p.window")}</span>
        </div>
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
          {(["land.p.k1", "land.p.k2", "land.p.k3", "land.p.k4"] as Key[]).map((k, i) => (
            <div key={k} className="bg-surface px-4 py-3">
              <p className="text-[11px] font-semibold text-muted-foreground">{t(k)}</p>
              <p className={cn("num mt-0.5 text-lg font-extrabold", i === 2 && (done.includes("pay") ? "text-foreground" : "text-danger"))}>
                {i === 0 ? "148" : i === 1 ? "61,4 mln" : i === 2 ? (done.includes("pay") ? "1,2 mln" : "4,8 mln") : "9"}
              </p>
            </div>
          ))}
        </div>
        <div className="flex items-end justify-between px-5 pt-4 pb-3">
          <div>
            <p className="font-heading text-lg font-extrabold tracking-[-0.02em]">{t("today.title")}</p>
            <p className="text-xs text-muted-foreground">{t("land.p.sub")}</p>
          </div>
          <span className="num rounded-full bg-ink px-2.5 py-0.5 text-xs font-bold text-surface" aria-live="polite">{left.length}</span>
        </div>
        <ul className="divide-y border-t">
          {ITEMS.map((it) => {
            const isDone = done.includes(it.key);
            return (
              <li key={it.key} className="relative flex items-center gap-3 px-5 py-3.5">
                <span className={cn("absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full transition-colors duration-200", isDone ? "bg-muted" : it.bar)} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm leading-snug font-bold transition-colors duration-200", isDone && "text-muted-foreground line-through decoration-1")}>{t(it.title)}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{isDone ? t(it.done) : t(it.why)}</p>
                </div>
                {isDone ? (
                  <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-brand-ink"><Check className="size-4" strokeWidth={3} /></span>
                ) : (
                  <button type="button" onClick={() => setDone((d) => [...d, it.key])} className="tap shrink-0 rounded-[10px] bg-brand px-3 py-2 text-xs font-bold text-brand-foreground hover:bg-brand-ink">{t(it.cta)}</button>
                )}
              </li>
            );
          })}
        </ul>
        {left.length === 0 && (
          <div className="rise flex items-center gap-3 border-t bg-brand-soft px-5 py-3.5 text-sm">
            <CircleCheck className="size-5 text-brand-ink" />
            <span className="flex-1 font-bold text-brand-ink">{t("land.p.clear")}</span>
            <button type="button" onClick={() => setDone([])} className="tap inline-flex items-center gap-1 text-xs font-bold text-brand-ink"><RotateCcw className="size-3.5" />{t("land.p.again")}</button>
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">{t("land.p.note")}</p>
    </div>
  );
}
