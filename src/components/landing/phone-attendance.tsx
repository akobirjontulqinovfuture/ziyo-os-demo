"use client";
import { useState } from "react";
import { Check, CheckCheck, Clock3, FileCheck2, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

type S = "present" | "absent" | "late" | "excused" | null;
const NAMES = ["Habibullayeva Afruza", "Qalandarov Islombek", "G‘afforov Sardorbek", "Ne’matova Anisa", "Salimboyeva Madinabonu", "Xurramova Shahrizoda", "Rahimberdiyev Abdulhamid", "Toshboyev Davlatbek"];
const OPTS = [
  { s: "present" as const, icon: Check, on: "bg-brand text-brand-foreground border-brand" },
  { s: "absent" as const, icon: X, on: "bg-danger text-white border-danger" },
  { s: "late" as const, icon: Clock3, on: "bg-warn text-white border-warn" },
  { s: "excused" as const, icon: FileCheck2, on: "bg-info text-white border-info" },
];

/** Phone mock of the real attendance screen. Tap "Barchasi keldi", then only the exceptions. */
export function PhoneAttendance() {
  const { t } = useT();
  const [st, setSt] = useState<S[]>(NAMES.map(() => null));
  const [taps, setTaps] = useState(0);
  const set = (i: number, s: S) => { setSt((a) => a.map((x, j) => (j === i ? s : x))); setTaps((n) => n + 1); };
  const marked = st.filter(Boolean).length;
  return (
    <div className="mx-auto w-[300px] rounded-[44px] border-[10px] border-ink bg-ink shadow-lift">
      <div className="overflow-hidden rounded-[34px] bg-background">
        <div className="flex justify-center pt-2"><span className="h-5 w-24 rounded-full bg-ink" /></div>
        <div className="px-4 pt-3 pb-2">
          <p className="text-[11px] font-semibold text-muted-foreground">Westminster 5 · 15:40</p>
          <p className="font-heading text-lg font-extrabold">{t("att.title")}</p>
        </div>
        <div className="flex items-center gap-2 px-4 pb-2">
          <button type="button" onClick={() => { setSt(NAMES.map(() => "present")); setTaps((n) => n + 1); }} className="tap inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-brand px-3 text-xs font-bold text-brand-foreground">
            <CheckCheck className="size-4" />{t("att.allPresent")}
          </button>
          <span className="num ml-auto text-[11px] font-bold text-muted-foreground" aria-live="polite">{marked}/{NAMES.length}</span>
        </div>
        <ul className="divide-y border-t bg-surface">
          {NAMES.map((n, i) => (
            <li key={n} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{n}</span>
              {OPTS.map((o) => (
                <button key={o.s} type="button" aria-label={t(("att." + o.s) as "att.present") + ": " + n} aria-pressed={st[i] === o.s} onClick={() => set(i, o.s)}
                  className={cn("tap grid size-7 place-items-center rounded-[8px] border", st[i] === o.s ? o.on : "bg-surface text-muted-foreground")}>
                  <o.icon className="size-3.5" strokeWidth={2.6} />
                </button>
              ))}
            </li>
          ))}
        </ul>
        <div className="flex h-11 items-center justify-center border-t bg-surface text-[11px] font-semibold text-muted-foreground">
          {marked === NAMES.length ? <span className="text-brand-ink">{t("land.m.done", { n: taps })}</span> : t("att.autosave")}
        </div>
      </div>
    </div>
  );
}
