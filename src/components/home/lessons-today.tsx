import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Card, CardHead, Empty } from "@/components/kit";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { nowMinTashkent } from "@/lib/time";
import { toMin, fromMin } from "@/lib/schedule";
import type { TodayLesson } from "@/server/queries/home";

export function LessonsToday({ lessons }: { lessons: TodayLesson[] }) {
  const { t } = useT();
  const now = nowMinTashkent();
  return (
    <Card>
      <CardHead title={t("lessons.today")} hint={lessons.length > 0 ? t("home.pulseLessons", { a: lessons.filter((l) => l.enrolled > 0 && l.marked >= l.enrolled).length, b: lessons.length }) : undefined} actions={<Link href="/app/groups?view=day" className="text-xs font-bold text-muted-foreground hover:text-foreground">{t("common.all")}</Link>} />
      {lessons.length === 0 ? (
        <Empty icon={<CalendarDays />} title={t("lessons.none")} />
      ) : (
        <ol className="px-3 pb-3">
          {lessons.map((l) => {
            const s = toMin(l.start), e = s + l.duration;
            const live = now >= s && now < e;
            const over = now >= e;
            const done = l.enrolled > 0 && l.marked >= l.enrolled;
            return (
              <li key={l.id}>
                <Link href={"/app/group?id=" + l.group_id + "&lesson=" + l.id} className="tap flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-muted">
                  <div className="num w-12 shrink-0 text-right">
                    <div className="text-[13px] font-bold">{l.start}</div>
                    <div className="text-[11px] text-muted-foreground">{fromMin(e)}</div>
                  </div>
                  <span className={cn("h-9 w-[3px] shrink-0 rounded-full", live ? "bg-brand" : over ? (done ? "bg-border" : "bg-warn") : "bg-border")} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{l.group}</div>
                    <div className="truncate text-xs text-muted-foreground">{[l.teacher, l.room].filter(Boolean).join(" · ")}</div>
                  </div>
                  {live && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-ink">{t("lessons.now")}</span>}
                  {over && !done && l.enrolled > 0 && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-bold text-warn">{t("lessons.mark")}</span>}
                  {done && <span className="num text-[11px] font-semibold text-muted-foreground">{l.marked}/{l.enrolled}</span>}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
