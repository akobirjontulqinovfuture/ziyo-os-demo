import { ScrollActive } from "@/components/scroll-active";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getContext } from "@/server/context";
import { getT } from "@/i18n/server";
import { Card, CardHead, Money, Empty, Initials } from "@/components/kit";
import { can } from "@/lib/permissions";
import { uuid, formatPhone } from "@/lib/validation";
import { addDays, fromMin, toMin } from "@/lib/schedule";
import { todayTashkent, nowMinTashkent } from "@/lib/time";
import { ensureLessons } from "@/server/domain";
import { debtors } from "@/server/queries/finance";
import { attendanceByLesson, byId, db, groupPrice, saveQuiet } from "@/lib/store";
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
  // Idempotent top-up, saved quietly (mutate() here would re-render forever).
  {
    const d0 = db();
    const before = d0.lessons.length;
    ensureLessons(d0, addDays(today, -21), addDays(today, 21));
    if (d0.lessons.length !== before) saveQuiet();
  }
  const d = db();
  const gr = byId(d.groups, id);
  const data = !gr ? null : (() => {
    const g = {
      id: gr.id, name: gr.name, course_id: gr.course_id, course: byId(d.courses, gr.course_id)?.name ?? "", teacher_id: gr.teacher_id, teacher: byId(d.teachers, gr.teacher_id)?.full_name ?? null,
      room_id: gr.room_id, room: byId(d.rooms, gr.room_id)?.name ?? null, days: gr.days, start: gr.start_time, duration: gr.duration_min, capacity: gr.capacity, price: groupPrice(d, gr), start_date: gr.start_date, archived: gr.archived,
    };
    const marksByLesson = attendanceByLesson(d);
    // students/enrollments/attendance select: students.read, or the teacher of one of the student's active groups.
    const taught = new Set(ctx.teacherId ? d.groups.filter((x) => x.teacher_id === ctx.teacherId).map((x) => x.id) : []);
    const seesStudent = (sid: string) => can(ctx.perms, "students.read") || d.enrollments.some((e) => e.student_id === sid && e.active && taught.has(e.group_id));
    const [lf, lt] = [addDays(today, -21), addDays(today, 14)];
    const lessons = d.lessons
      .filter((l) => l.group_id === id && l.date >= lf && l.date <= lt)
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.start_time < b.start_time ? -1 : a.start_time > b.start_time ? 1 : 0))
      .map((l) => ({ id: l.id, date: l.date, start: l.start_time, status: l.status as string, marked: marksByLesson.get(l.id)?.length ?? 0 }));
    const pastOrToday = lessons.filter((l) => l.date <= today && l.status === "scheduled");
    const selected = lessons.find((l) => l.id === sp.lesson) ?? pastOrToday.at(-1) ?? lessons.find((l) => l.status === "scheduled") ?? null;
    const selDate = selected?.date ?? null;
    const students = d.enrollments
      .filter((e) => e.group_id === id && (e.active || (selDate !== null && e.end_date !== null && e.end_date >= selDate)) && (selDate === null || e.start_date <= selDate))
      .map((e) => ({ e, s: byId(d.students, e.student_id) }))
      .filter((x) => x.s && x.s.archived_at === null && seesStudent(x.s.id))
      .map((x) => ({ id: x.s!.id, full_name: x.s!.full_name, phone: x.s!.phone, enrollment_id: x.e.id }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    const marks = selected ? (marksByLesson.get(selected.id) ?? []).filter((m) => seesStudent(m.student_id)).map((m) => ({ student_id: m.student_id, status: m.status as string, grade: m.grade, comment: m.comment })) : [];
    type Hist = { status?: string; student_id?: string };
    // audit_logs visibility: audit.read, students.read (rows with a student), or attendance rows of a group the user may mark.
    const canMark = can(ctx.perms, "attendance.write") || (can(ctx.perms, "attendance.own") && gr.teacher_id === (ctx.teacherId ?? "__none__"));
    const seeAudit = can(ctx.perms, "audit.read") || can(ctx.perms, "students.read") || canMark;
    const history = !selected || !seeAudit ? [] : d.audit_logs
      .filter((a) => a.entity === "attendance" && ((a.after ?? a.before)?.lesson_id as string | undefined) === selected.id)
      .sort((a, b) => (a.created_at !== b.created_at ? (a.created_at < b.created_at ? 1 : -1) : b.id - a.id))
      .slice(0, 40)
      .map((a) => ({ id: a.id, action: a.action as string, before: a.before as Hist | null, after: a.after as Hist | null, created_at: a.created_at, actor: byId(d.users, a.actor_id)?.full_name ?? null }));
    const debtMap = can(ctx.perms, "payments.read") ? new Map(debtors(d, today).map((x) => [x.id, x.debt])) : null;
    return { g, lessons, selected, students, marks, history, debtMap, canMark };
  })();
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
                    {debt > 0 && <Money value={debt} className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger" />}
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
