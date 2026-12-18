import { can } from "@/lib/permissions";
import { runEngine, type ActionItem, type Snapshot } from "@/lib/engine";
import { detectConflicts, addDays, weekStart } from "@/lib/schedule";
import { monthStart } from "@/lib/money";
import { nowMinTashkent, todayTashkent } from "@/lib/time";
import { ensureLessons, ensureMonthlyInvoices } from "@/server/domain";
import type { Ctx } from "@/server/context";
import { debtors } from "./finance";
import { attendanceByLesson, byId, db, enrolledCount, saveQuiet } from "@/lib/store";

export type TodayLesson = { id: string; group_id: string; group: string; start: string; duration: number; teacher: string | null; room: string | null; status: string; marked: number; enrolled: number };
export type HomeData = {
  kpi: { students: number; revenue: number | null; debt: number | null; lessonsToday: number };
  /** Small series for KPI sparklines: 8 weekly points (students, revenue) and this week's lessons per day. */
  trend: { students: number[]; revenue: number[] | null; lessons: number[]; lessonsTodayIndex: number };
  /** Debt split by how long it is overdue: up to 7 days, 8-30, over 30. Real amounts, for the debt KPI mini bar. */
  debtAging: { n: number; amount: number }[] | null;
  items: ActionItem[];
  lessons: TodayLesson[];
  drafts: { id: string; kind: string; body: string; student: string | null; connected: boolean }[];
  onboardingStep: number;
};

/** Instant of Tashkent midnight at the start of a calendar date. */
const tashkentMidnight = (date: string) => Date.parse(date + "T00:00:00+05:00");

export async function loadHome(ctx: Ctx): Promise<HomeData> {
  const today = todayTashkent();
  const nowMin = nowMinTashkent();
  const teacherOnly = !can(ctx.perms, "attendance.write") && can(ctx.perms, "attendance.own");
  const money = can(ctx.perms, "payments.read");

  // Idempotent top-ups, saved quietly (mutate() here would re-render forever).
  {
    const d0 = db();
    const before = d0.lessons.length + d0.invoices.length;
    const wk0 = weekStart(today);
    ensureLessons(d0, wk0, addDays(today, 7));
    if (can(ctx.perms, "students.write") || can(ctx.perms, "payments.write")) ensureMonthlyInvoices(d0);
    if (d0.lessons.length + d0.invoices.length !== before) saveQuiet();
  }
  const d = db();
  const wk = weekStart(today);
  const marks = attendanceByLesson(d);
  const ownTeacher = ctx.teacherId;

  const weekEnd = addDays(today, 6);
  const lessonRows = d.lessons
    .filter((l) => {
      if (l.date < wk || l.date > weekEnd || l.status !== "scheduled") return false;
      if (teacherOnly && (ownTeacher === null || l.teacher_id !== ownTeacher)) return false;
      const g = byId(d.groups, l.group_id);
      return !!g && !g.archived;
    })
    .map((l) => ({
      id: l.id, group_id: l.group_id, group: byId(d.groups, l.group_id)!.name, start: l.start_time, duration: l.duration_min, date: l.date,
      teacher: byId(d.teachers, l.teacher_id)?.full_name ?? null, room: byId(d.rooms, l.room_id)?.name ?? null, status: l.status as string,
      marked: marks.get(l.id)?.length ?? 0, enrolled: enrolledCount(d, l.group_id, l.date),
    }))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const todayLessons: TodayLesson[] = lessonRows.filter((l) => l.date === today).map(({ date: _date, ...l }) => l);

  let students: number;
  if (teacherOnly) {
    const set = new Set<string>();
    for (const e of d.enrollments) {
      if (!e.active) continue;
      const g = byId(d.groups, e.group_id);
      if (g && ownTeacher !== null && g.teacher_id === ownTeacher) set.add(e.student_id);
    }
    students = set.size;
  } else students = d.students.filter((s) => s.status === "active" && !s.archived_at).length;

  const points = Array.from({ length: 8 }, (_, i) => addDays(today, -49 + 7 * i));
  const groupIds = new Set(d.groups.map((g) => g.id));
  const studentTrend = teacherOnly
    ? []
    : points.map((day) => {
        const set = new Set<string>();
        for (const e of d.enrollments) if (groupIds.has(e.group_id) && e.start_date <= day && (e.active || (e.end_date !== null && e.end_date >= day))) set.add(e.student_id);
        return set.size;
      });
  const okPayments = money ? d.payments.filter((p) => p.status === "ok").map((p) => ({ t: Date.parse(p.paid_at), amount: p.amount })) : [];
  const revenueTrend = money
    ? points.map((day) => {
        const lo = tashkentMidnight(addDays(day, -6)), hi = tashkentMidnight(addDays(day, 1));
        return okPayments.reduce((s, p) => (p.t >= lo && p.t < hi ? s + p.amount : s), 0);
      })
    : null;
  const lessonTrend = Array.from({ length: 7 }, (_, i) => lessonRows.filter((l) => l.date === addDays(wk, i)).length);

  let revenue: number | null = null;
  let debtTotal: number | null = null;
  let overdue: Snapshot["overdue"] = [];
  let debtById = new Map<string, number>();
  let debtAging: HomeData["debtAging"] = null;
  if (money) {
    const ms = tashkentMidnight(monthStart(today));
    revenue = okPayments.reduce((s, p) => (p.t >= ms ? s + p.amount : s), 0);
    const dl = debtors(d, today);
    debtTotal = dl.reduce((s, x) => s + x.debt, 0);
    overdue = dl.map((x) => ({ studentId: x.id, name: x.full_name, debt: x.debt, oldestDue: x.oldest }));
    debtById = new Map(dl.map((x) => [x.id, x.debt]));
    debtAging = [{ n: 0, amount: 0 }, { n: 0, amount: 0 }, { n: 0, amount: 0 }];
    const t0 = Date.parse(today + "T00:00:00Z");
    for (const x of dl) {
      const days = Math.round((t0 - Date.parse(x.oldest + "T00:00:00Z")) / 86_400_000);
      const b = debtAging[days > 30 ? 2 : days > 7 ? 1 : 0];
      b.n++;
      b.amount += x.debt;
    }
  }

  const openStages = new Set(["new", "contacted", "trial"]);
  const leads: Snapshot["leads"] = can(ctx.perms, "leads.write")
    ? d.leads.filter((l) => openStages.has(l.stage)).map((l) => ({ id: l.id, name: l.full_name, stage: l.stage as "new" | "contacted" | "trial", createdAt: l.created_at, nextContactAt: l.next_contact_at }))
    : [];
  const groups: Snapshot["groups"] = can(ctx.perms, "leads.write")
    ? d.groups.filter((g) => !g.archived).map((g) => ({
        id: g.id, name: g.name, capacity: g.capacity, courseId: g.course_id,
        enrolled: d.enrollments.filter((e) => e.group_id === g.id && e.active).length,
        waitingLeads: d.leads.filter((l) => l.course_id === g.course_id && openStages.has(l.stage)).length,
      }))
    : [];
  let conflicts: Snapshot["conflicts"] = [];
  if (can(ctx.perms, "schedule.write")) {
    const cEnd = addDays(today, 6);
    const rows = d.lessons
      .filter((l) => l.date >= today && l.date <= cEnd && l.status === "scheduled" && !(byId(d.groups, l.group_id)?.archived ?? true))
      .map((l) => ({ id: l.id, label: byId(d.groups, l.group_id)!.name, teacherId: l.teacher_id, roomId: l.room_id, date: l.date, start: l.start_time, duration: l.duration_min }));
    conflicts = detectConflicts(rows).map((c) => ({
      a: { groupName: c.a.label ?? "", date: c.a.date, start: c.a.start },
      b: { groupName: c.b.label ?? "", date: c.b.date, start: c.b.start },
      kind: c.kind,
    }));
  }
  const absences: Snapshot["absences"] = [];
  if (can(ctx.perms, "students.read")) {
    const since = addDays(today, -30);
    const lessonById = new Map(d.lessons.map((l) => [l.id, l]));
    const perStudent = new Map<string, { date: string; start: string; status: string }[]>();
    for (const a of d.attendance) {
      const l = lessonById.get(a.lesson_id);
      if (!l || l.date < since) continue;
      const list = perStudent.get(a.student_id);
      const row = { date: l.date, start: l.start_time, status: a.status as string };
      if (list) list.push(row); else perStudent.set(a.student_id, [row]);
    }
    for (const s of d.students) {
      if (s.archived_at || s.status !== "active") continue;
      const list = perStudent.get(s.id);
      if (!list) continue;
      const absent = list.filter((x) => x.status === "absent").length;
      if (absent < 2) continue;
      list.sort((a, b) => (a.date !== b.date ? (a.date > b.date ? -1 : 1) : a.start > b.start ? -1 : a.start < b.start ? 1 : 0));
      absences.push({ studentId: s.id, name: s.full_name, absent, lastStatuses: list.slice(0, 3).map((x) => x.status), debt: debtById.get(s.id) ?? 0 });
    }
  }
  const now = Date.now();
  const snoozed = d.tasks.filter((t) => t.rule_key !== null && t.snoozed_until !== null && Date.parse(t.snoozed_until) > now).map((t) => t.rule_key!);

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
    ? d.notifications
        .filter((n) => n.status === "draft" || n.status === "failed")
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, 20)
        .map((n) => {
          const p = byId(d.parents, n.parent_id);
          return { id: n.id, kind: n.kind, body: n.body, student: byId(d.students, n.student_id)?.full_name ?? null, connected: p ? p.telegram_opt_in && p.telegram_chat_id !== null : false };
        })
    : [];

  return {
    kpi: { students, revenue, debt: debtTotal, lessonsToday: todayLessons.length },
    trend: { students: studentTrend, revenue: revenueTrend, lessons: lessonTrend, lessonsTodayIndex: Math.round((Date.parse(today) - Date.parse(wk)) / 86_400_000) },
    debtAging,
    items,
    lessons: todayLessons,
    drafts,
    onboardingStep: ctx.org.onboardingStep,
  };
}
