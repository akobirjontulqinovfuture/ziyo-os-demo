import { asUser } from "@/lib/db";
import { can } from "@/lib/permissions";
import { runEngine, type ActionItem, type Snapshot } from "@/lib/engine";
import { detectConflicts, addDays, weekStart } from "@/lib/schedule";
import { monthStart } from "@/lib/money";
import { nowMinTashkent, todayTashkent } from "@/lib/time";
import { ensureLessons, ensureMonthlyInvoices } from "@/server/domain";
import type { Ctx } from "@/server/context";
import { debtors } from "./finance";

export type TodayLesson = { id: string; group_id: string; group: string; start: string; duration: number; teacher: string | null; room: string | null; status: string; marked: number; enrolled: number };
export type HomeData = {
  kpi: { students: number; revenue: number | null; debt: number | null; lessonsToday: number };
  /** Small series for KPI sparklines: 8 weekly points (students, revenue) and this week's lessons per day. */
  trend: { students: number[]; revenue: number[] | null; lessons: number[]; lessonsTodayIndex: number };
  items: ActionItem[];
  lessons: TodayLesson[];
  drafts: { id: string; kind: string; body: string; student: string | null; connected: boolean }[];
  onboardingStep: number;
};

export async function loadHome(ctx: Ctx): Promise<HomeData> {
  const today = todayTashkent();
  const nowMin = nowMinTashkent();
  const teacherOnly = !can(ctx.perms, "attendance.write") && can(ctx.perms, "attendance.own");
  const money = can(ctx.perms, "payments.read");
  return asUser(ctx.userId, async (q) => {
    const wk = weekStart(today);
    await ensureLessons(q, ctx.org.id, wk, addDays(today, 7));
    if (can(ctx.perms, "students.write") || can(ctx.perms, "payments.write")) await ensureMonthlyInvoices(q, ctx.org.id);

    const teacherFilter = teacherOnly ? " and l.teacher_id = '" + (ctx.teacherId ?? "00000000-0000-0000-0000-000000000000") + "'" : "";
    const lessonRows = await q<TodayLesson & { date: string }>(
      `select l.id, l.group_id, g.name as group, to_char(l.start_time, 'HH24:MI') as start, l.duration_min as duration, l.date,
              t.full_name as teacher, r.name as room, l.status,
              (select count(*)::int from attendance a where a.lesson_id = l.id) as marked,
              (select count(*)::int from enrollments e where e.group_id = l.group_id and e.start_date <= l.date and (e.active or e.end_date >= l.date)) as enrolled
         from lessons l join groups g on g.id = l.group_id left join teachers t on t.id = l.teacher_id left join rooms r on r.id = l.room_id
        where l.org_id = $1 and l.date between $2 and $3 and l.status = 'scheduled' and not g.archived ${teacherFilter}
        order by l.date, l.start_time`,
      [ctx.org.id, wk, addDays(today, 6)],
    );
    const todayLessons = lessonRows.filter((l) => l.date === today);

    const [{ students }] = await q<{ students: number }>(
      teacherOnly
        ? "select count(distinct e.student_id)::int as students from enrollments e join groups g on g.id = e.group_id where g.org_id = $1 and e.active and g.teacher_id = $2"
        : "select count(*)::int as students from students where org_id = $1 and status = 'active' and archived_at is null",
      teacherOnly ? [ctx.org.id, ctx.teacherId] : [ctx.org.id],
    );

    const studentTrend = teacherOnly
      ? []
      : (await q<{ n: number }>(
          "select (select count(distinct e.student_id) from enrollments e join groups g on g.id = e.group_id where g.org_id = $1 and e.start_date <= d::date and (e.active or e.end_date >= d::date))::int as n from generate_series($2::date - 49, $2::date, interval '7 days') d order by d",
          [ctx.org.id, today],
        )).map((r) => r.n);
    const revenueTrend = money
      ? (await q<{ n: number }>(
          "select coalesce((select sum(amount) from payments p where p.org_id = $1 and p.status = 'ok' and p.paid_at >= (d::date - 6)::timestamp at time zone 'Asia/Tashkent' and p.paid_at < (d::date + 1)::timestamp at time zone 'Asia/Tashkent'), 0)::bigint as n from generate_series($2::date - 49, $2::date, interval '7 days') d order by d",
          [ctx.org.id, today],
        )).map((r) => Number(r.n))
      : null;
    const lessonTrend = Array.from({ length: 7 }, (_, i) => lessonRows.filter((l) => l.date === addDays(wk, i)).length);

    let revenue: number | null = null;
    let debtTotal: number | null = null;
    let overdue: Snapshot["overdue"] = [];
    let debtById = new Map<string, number>();
    if (money) {
      [{ revenue }] = await q<{ revenue: number }>("select coalesce(sum(amount), 0)::bigint as revenue from payments where org_id = $1 and status = 'ok' and paid_at >= $2::date", [ctx.org.id, monthStart(today)]);
      const d = await debtors(q, ctx.org.id, today);
      debtTotal = d.reduce((s, x) => s + x.debt, 0);
      overdue = d.map((x) => ({ studentId: x.id, name: x.full_name, debt: x.debt, oldestDue: x.oldest }));
      debtById = new Map(d.map((x) => [x.id, x.debt]));
    }

    const leads = can(ctx.perms, "leads.write")
      ? await q<{ id: string; name: string; stage: "new" | "contacted" | "trial"; createdAt: string; nextContactAt: string | null }>(
          `select id, full_name as name, stage, created_at as "createdAt", next_contact_at as "nextContactAt" from leads where org_id = $1 and stage in ('new','contacted','trial')`,
          [ctx.org.id],
        )
      : [];
    const groups = can(ctx.perms, "leads.write")
      ? await q<Snapshot["groups"][number]>(
          `select g.id, g.name, g.capacity, g.course_id as "courseId",
                  (select count(*)::int from enrollments e where e.group_id = g.id and e.active) as enrolled,
                  (select count(*)::int from leads l where l.org_id = g.org_id and l.course_id = g.course_id and l.stage in ('new','contacted','trial')) as "waitingLeads"
             from groups g where g.org_id = $1 and not g.archived`,
          [ctx.org.id],
        )
      : [];
    let conflicts: Snapshot["conflicts"] = [];
    if (can(ctx.perms, "schedule.write")) {
      const rows = await q<{ id: string; group: string; teacher_id: string | null; room_id: string | null; date: string; start: string; duration: number }>(
        `select l.id, g.name as group, l.teacher_id, l.room_id, l.date, to_char(l.start_time, 'HH24:MI') as start, l.duration_min as duration
           from lessons l join groups g on g.id = l.group_id where l.org_id = $1 and l.date between $2 and $3 and l.status = 'scheduled' and not g.archived`,
        [ctx.org.id, today, addDays(today, 6)],
      );
      conflicts = detectConflicts(rows.map((r) => ({ id: r.id, label: r.group, teacherId: r.teacher_id, roomId: r.room_id, date: r.date, start: r.start, duration: r.duration }))).map((c) => ({
        a: { groupName: c.a.label ?? "", date: c.a.date, start: c.a.start },
        b: { groupName: c.b.label ?? "", date: c.b.date, start: c.b.start },
        kind: c.kind,
      }));
    }
    const absences = can(ctx.perms, "students.read")
      ? (
          await q<{ id: string; name: string; absent: number; statuses: string[] }>(
            `select s.id, s.full_name as name, count(*) filter (where a.status = 'absent')::int as absent,
                    (array_agg(a.status::text order by l.date desc))[1:3] as statuses
               from attendance a join lessons l on l.id = a.lesson_id join students s on s.id = a.student_id
              where a.org_id = $1 and l.date >= $2::date - 30 and s.archived_at is null and s.status = 'active'
              group by s.id, s.full_name having count(*) filter (where a.status = 'absent') >= 2`,
            [ctx.org.id, today],
          )
        ).map((r) => ({ studentId: r.id, name: r.name, absent: r.absent, lastStatuses: r.statuses, debt: debtById.get(r.id) ?? 0 }))
      : [];
    const snoozed = (await q<{ rule_key: string }>("select rule_key from tasks where org_id = $1 and rule_key is not null and snoozed_until > now()", [ctx.org.id])).map((r) => r.rule_key);

    const snapshot: Snapshot = {
      today,
      nowMin,
      overdue,
      lessons: lessonRows.map((l) => ({ lessonId: l.id, groupId: l.group_id, groupName: l.group, date: l.date, start: l.start, duration: l.duration, marked: l.marked, enrolled: l.enrolled, teacherName: l.teacher })).filter((l) => l.date <= today),
      leads,
      groups,
      conflicts,
      absences,
      snoozed,
    };
    const items = runEngine(snapshot, new Date().toISOString());

    const drafts = can(ctx.perms, "students.write")
      ? await q<{ id: string; kind: string; body: string; student: string | null; connected: boolean }>(
          `select n.id, n.kind, n.body, s.full_name as student, coalesce(p.telegram_opt_in and p.telegram_chat_id is not null, false) as connected
             from notifications n left join students s on s.id = n.student_id left join parents p on p.id = n.parent_id
            where n.org_id = $1 and n.status in ('draft', 'failed') order by n.created_at desc limit 20`,
          [ctx.org.id],
        )
      : [];

    return {
      kpi: { students, revenue, debt: debtTotal, lessonsToday: todayLessons.length },
      trend: { students: studentTrend, revenue: revenueTrend, lessons: lessonTrend, lessonsTodayIndex: Math.round((Date.parse(today) - Date.parse(wk)) / 86_400_000) },
      items,
      lessons: todayLessons,
      drafts,
      onboardingStep: ctx.org.onboardingStep,
    };
  });
}
