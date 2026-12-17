"use client";
import { AlertTriangle } from "lucide-react";
import { useT } from "@/i18n/client";
import type { ScheduleCheck } from "@/server/actions/groups";

/** Shows teacher/room clashes and offers free times as one-tap chips. */
export function ScheduleCheckBox({ check, onPick, onForce }: { check: ScheduleCheck; onPick: (s: { date?: string; start: string }) => void; onForce: () => void }) {
  const { t } = useT();
  return (
    <div className="rounded-xl border border-warn/30 bg-warn-soft p-3.5 text-sm" role="alert">
      <p className="flex items-center gap-2 font-bold text-warn"><AlertTriangle className="size-4" />{t("sched.clashTitle")}</p>
      <ul className="mt-1.5 grid gap-0.5 text-[13px] text-foreground/80">
        {check.clashes.map((c, i) => (
          <li key={i}>{t(c.kind === "teacher" ? "sched.clashTeacher" : "sched.clashRoom", { group: c.group, date: c.date, time: c.start })}</li>
        ))}
      </ul>
      {check.suggestions.length > 0 && (
        <>
          <p className="mt-3 text-xs font-bold text-muted-foreground uppercase">{t("sched.freeTimes")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {check.suggestions.map((s, i) => (
              <button key={i} type="button" onClick={() => onPick(s)} className="tap num h-9 rounded-lg border bg-surface px-3 text-[13px] font-bold hover:border-ink">
                {s.date ? s.date.slice(5) + " · " : ""}{s.start}
              </button>
            ))}
          </div>
        </>
      )}
      <button type="button" onClick={onForce} className="mt-3 text-xs font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground">{t("sched.saveAnyway")}</button>
    </div>
  );
}
