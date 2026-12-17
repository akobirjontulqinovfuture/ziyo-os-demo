import { ScrollActive } from "@/components/scroll-active";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getContext } from "@/server/context";
import { asUser } from "@/lib/db";
import { getT } from "@/i18n/server";
import { Card, CardHead, Money, Empty, Initials } from "@/components/kit";
import { can } from "@/lib/permissions";
import { uuid, formatPhone } from "@/lib/validation";
import { addDays, fromMin, toMin } from "@/lib/schedule";
import { todayTashkent, nowMinTashkent } from "@/lib/time";
import { ensureLessons } from "@/server/domain";
import { debtors } from "@/server/queries/finance";
import { cn } from "@/lib/utils";
import { AttendanceBoard } from "@/components/attendance/attendance-board";
import { GroupHeaderActions } from "@/components/schedule/group-header-actions";
import { QuickButton } from "@/components/quick/quick-button";
import type { Key } from "@/i18n/t";

const DAY: Key[] = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lesson?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!uuid.safeParse(id).success) notFound();
  const ctx = await getContext();
  const { t } = await getT();
  const today = todayTashkent();
  const data = await asUser(ctx.userId, async (q) => {
    const [g] = await q<{ id: string; name: string; course_id: string; course: string; teacher_id: string | null; teacher: string | null; room_id: string | null; room: string | null; days: number[]; start: string; duration: number; capacity: number; price: number; start_date: string; archived: boolean }>(
      `select g.id, g.name, g.course_id, c.name as course, g.teacher_id, t.full_name as teacher, g.room_id, r.name as room, g.days, to_char(g.start_time, 'HH24:MI') as start,
              g.duration_min as duration, g.capacity, coalesce(g.price_override, c.price) as price, g.start_date, g.archived
         from groups g join courses c on c.id = g.course_id left join teachers t on t.id = g.teacher_id left join rooms r on r.id = g.room_id
        where g.id = $1 and g.org_id = $2`,
      [id, ctx.org.id],
    );
    if (!g) return null;
    await ensureLessons(q, ctx.org.id, addDays(today, -21), addDays(today, 21));
    const lessons = await q<{ id: string; date: string; start: string; status: string; marked: number }>(
      `select l.id, l.date, to_char(l.start_time, 'HH24:MI') as start, l.status, (select count(*)::int from attendance a where a.lesson_id = l.id) as marked
         from lessons l where l.group_id = $1 and l.date between $2 and $3 order by l.date, l.start_time`,
      [id, addDays(today, -21), addDays(today, 14)],
    );
    const pastOrToday = lessons.filter((l) => l.date <= today && l.status === "scheduled");
    const selected = lessons.find((l) => l.id === sp.lesson) ?? pastOrToday.at(-1) ?? lessons.find((l) => l.status === "scheduled") ?? null;
    const students = await q<{ id: string; full_name: string; phone: string | null; enrollment_id: string }>(
      `select s.id, s.full_name, s.phone, e.id as enrollment_id from enrollments e join students s on s.id = e.student_id
        where e.group_id = $1 and (e.active or ($2::date is not null and e.end_date >= $2::date)) and ($2::date is null or e.start_date <= $2::date) and s.archived_at is null
        order by s.full_name`,
      [id, selected?.date ?? null],
    );
    const marks = selected
      ? await q<{ student_id: string; status: string; grade: number | null; comment: string | null }>("select student_id, status, grade, comment from attendance where lesson_id = $1", [selected.id])
      : [];
    const history = selected
      ? await q<{ id: number; action: string; before: { status?: string; student_id?: string } | null; after: { status?: string; student_id?: string } | null; created_at: string; actor: string | null }>(
          `select a.id, a.action, a.before, a.after, a.created_at, u.full_name as actor from audit_logs a left join users u on u.id = a.actor_id
            where a.entity = 'attendance' and (coalesce(a.after, a.before) ->> 'lesson_id') = $1::text order by a.created_at desc limit 40`,
          [selected.id],
        )
      : [];
    const debtMap = can(ctx.perms, "payments.read") ? new Map((await debtors(q, ctx.org.id, today)).map((d) => [d.id, d.debt])) : null;
    const [{ allowed }] = await q<{ allowed: boolean }>("select app.can_mark_group($1, $2) as allowed", [ctx.org.id, id]);
    return { g, lessons, selected, students, marks, history, debtMap, canMark: allowed };
  });
  if (!data) notFound();
  const { g } = data;
  const end = fromMin(toMin(g.start) + g.duration);
  const nowMin = nowMinTashkent();
  const sel = data.selected;
  const notStarted = sel ? sel.date > today || (sel.date === today && toMin(sel.start) > nowMin + 30) : false;

  return (
    <>
      <Link href="/app/groups" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />{t("nav.groups")}</Link>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.03em] md:text-[32px]">{g.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {g.course} · {g.days.map((d) => t(DAY[d - 1])).join(", ")} · <span className="num">{g.start}–{end}</span>{g.teacher ? " · " + g.teacher : ""}{g.room ? " · " + g.room : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(ctx.perms, "students.write") && data.students.length < g.capacity && <QuickButton kind="student" preset={{ groupId: g.id }} variant="outline" />}
          {can(ctx.perms, "groups.write") && (
            <GroupHeaderActions group={{ id: g.id, name: g.name, courseId: g.course_id, teacherId: g.teacher_id, roomId: g.room_id, days: g.days, startTime: g.start, durationMin: g.duration, capacity: g.capacity, startDate: g.start_date }} />
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="overflow-hidden">
          <div className="border-b px-4 pt-4 pb-3 md:px-5">
            <h2 className="text-[15px] font-bold">{t("att.title")}</h2>
            <ScrollActive className="scrollbar-none relative -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 md:-mx-5 md:px-5 [mask-image:linear-gradient(90deg,transparent,black_16px,black_calc(100%-24px),transparent)]">
              {data.lessons.map((l) => {
                const active = sel?.id === l.id;
                return (
                  <Link key={l.id} href={"/app/group?id=" + g.id + "&lesson=" + l.id} scroll={false} aria-current={active ? "true" : undefined}
                    className={cn("tap flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-[11px] font-semibold",
                      active ? "border-ink bg-ink text-surface" : l.date === today ? "border-brand bg-brand-soft" : "bg-surface",
                      l.status === "cancelled" && !active && "text-muted-foreground line-through")}>
                    <span className="num text-[14px] font-extrabold">{l.date.slice(8)}</span>
                    <span className={cn("mt-0.5 size-1.5 rounded-full", l.marked > 0 ? "bg-brand" : l.date < today && l.status === "scheduled" ? "bg-warn" : "bg-transparent")} />
                  </Link>
                );
              })}
            </ScrollActive>
          </div>
          {!sel ? (
            <Empty title={t("lessons.noneDay")} />
          ) : data.students.length === 0 ? (
            <Empty title={t("att.noStudents")} action={can(ctx.perms, "students.write") ? <QuickButton kind="student" preset={{ groupId: g.id }} /> : undefined} />
          ) : (
            <AttendanceBoard
              key={sel.id}
              lessonId={sel.id}
              date={sel.date}
              cancelled={sel.status === "cancelled"}
              notStarted={notStarted}
              canMark={data.canMark}
              students={data.students.map((s) => ({ id: s.id, name: s.full_name }))}
              marks={data.marks.map((m) => ({ studentId: m.student_id, status: m.status as "present", grade: m.grade, comment: m.comment }))}
              history={data.history.map((h) => ({ id: h.id, student: data.students.find((s) => s.id === (h.after?.student_id ?? h.before?.student_id))?.full_name ?? "", from: h.before?.status ?? null, to: h.after?.status ?? null, at: h.created_at, actor: h.actor }))}
            />
          )}
        </Card>

        <Card>
          <CardHead title={t("group.students", { a: data.students.length, b: g.capacity })} hint={<Money value={g.price} />} />
          <ul className="divide-y border-t">
            {data.students.map((s) => {
              const debt = data.debtMap?.get(s.id) ?? 0;
              return (
                <li key={s.id}>
                  <Link href={"/app/student?id=" + s.id} className="tap flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60">
                    <Initials name={s.full_name} className="size-8 text-xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{s.full_name}</span>
                      <span className="num block truncate text-[11px] text-muted-foreground">{formatPhone(s.phone)}</span>
                    </span>
                    {debt > 0 && <Money value={debt} className="text-xs font-bold text-danger" unit={false} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
