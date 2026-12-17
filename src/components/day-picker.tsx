"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n/t";

export const DAY_KEYS = ["", "day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"] as const;

/** Weekday chips that submit as repeated "days" fields. Presets cover the two usual patterns. */
export function DayPicker({ name = "days", defaultValue = [1, 3, 5], onChange }: { name?: string; defaultValue?: number[]; onChange?: (d: number[]) => void }) {
  const { t } = useT();
  const [days, setDays] = useState<number[]>(defaultValue);
  const set = (d: number[]) => { setDays(d); onChange?.(d); };
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5" role="group" aria-label={t("group.days")}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const on = days.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              onClick={() => set(on ? days.filter((x) => x !== d) : [...days, d].sort())}
              className={cn("tap h-10 min-w-0 flex-1 rounded-[10px] border text-[13px] font-bold", on ? "border-ink bg-ink text-surface" : "bg-surface text-muted-foreground hover:border-foreground/25")}
            >
              {t(DAY_KEYS[d] as Key)}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 text-xs">
        <button type="button" className="tap rounded-lg bg-muted px-2.5 py-1 font-semibold text-muted-foreground hover:text-foreground" onClick={() => set([1, 3, 5])}>{t("group.oddDays")}</button>
        <button type="button" className="tap rounded-lg bg-muted px-2.5 py-1 font-semibold text-muted-foreground hover:text-foreground" onClick={() => set([2, 4, 6])}>{t("group.evenDays")}</button>
      </div>
      {days.map((d) => <input key={d} type="hidden" name={name} value={d} />)}
    </div>
  );
}
