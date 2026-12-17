import { can } from "@/lib/permissions";
import { allocateFifo, debtOn, balance, type InvoiceState } from "@/lib/money";
import { todayTashkent } from "@/lib/time";
import type { Ctx } from "@/server/context";
import { byId, db } from "@/lib/store";

export type Student360 = {
  s: { id: string; full_name: string; phone: string | null; birth_date: string | null; status: string; notes: string | null; source: string | null; created_at: string; parent_id: string | null };
  parent: { id: string; full_name: string | null; phone: string; telegram_opt_in: boolean; has_portal: boolean } | null;
  enrollments: { id: string; group_id: string; group: string; course: string; days: number[]; start: string; teacher: string | null; start_date: string; discount_percent: number; price: number }[];
  attendance: { date: string; group: string; status: string; grade: number | null; comment: string | null }[];
  stats: { present: number; total: number; avgGrade: number | null };
  money: null | { debt: number; balance: number; invoices: InvoiceState[]; payments: { id: string; amount: number; method: string; paid_at: string; receipt_no: number; status: string; void_reason: string | null; note: string | null }[] };
  history: { id: number; action: string; entity: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string; actor: string | null }[];
};

export async function loadStudent(ctx: Ctx, id: string): Promise<Student360 | null> {
  const d = db();
  const st = byId(d.students, id);
  if (!st) return null;
  const s: Student360["s"] = { id: st.id, full_name: st.full_name, phone: st.phone, birth_date: st.birth_date, status: st.status, notes: st.notes, source: st.source, created_at: st.created_at, parent_id: st.parent_id };
  const p = byId(d.parents, st.parent_id);
  const parent: Student360["parent"] = p ? { id: p.id, full_name: p.full_name, phone: p.phone, telegram_opt_in: p.telegram_opt_in, has_portal: p.portal_token_hash !== null } : null;

  const enrollments: Student360["enrollments"] = d.enrollments
    .filter((e) => e.student_id === id && e.active)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .flatMap((e) => {
      const g = byId(d.groups, e.group_id);
      const c = g ? byId(d.courses, g.course_id) : undefined;
      if (!g || !c) return [];
      return [{ id: e.id, group_id: g.id, group: g.name, course: c.name, days: g.days, start: g.start_time, teacher: byId(d.teachers, g.teacher_id)?.full_name ?? null, start_date: e.start_date, discount_percent: e.discount_percent, price: g.price_override ?? c.price }];
    });

  const lessonById = new Map(d.lessons.map((l) => [l.id, l]));
  const attendance: Student360["attendance"] = d.attendance
    .filter((a) => a.student_id === id && lessonById.has(a.lesson_id))
    .map((a) => {
      const l = lessonById.get(a.lesson_id)!;
      return { date: l.date, group: byId(d.groups, l.group_id)?.name ?? "", status: a.status as string, grade: a.grade, comment: a.comment, start: l.start_time };
    })
    .sort((a, b) => (a.date !== b.date ? (a.date > b.date ? -1 : 1) : a.start > b.start ? -1 : a.start < b.start ? 1 : 0))
    .slice(0, 40)
    .map(({ start: _start, ...a }) => a);
  const recent = attendance.filter((a) => a.date >= new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
  const grades = attendance.map((a) => a.grade).filter((g): g is number => g != null);
  const stats = {
    present: recent.filter((a) => a.status === "present" || a.status === "late").length,
    total: recent.filter((a) => a.status !== "excused").length,
    avgGrade: grades.length ? Math.round((grades.reduce((x, y) => x + y, 0) / grades.length) * 10) / 10 : null,
  };
  let money: Student360["money"] = null;
  if (can(ctx.perms, "payments.read")) {
    const inv = d.invoices.filter((i) => i.student_id === id).sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0));
    const payments: NonNullable<Student360["money"]>["payments"] = d.payments
      .filter((x) => x.student_id === id)
      .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at))
      .map((x) => ({ id: x.id, amount: x.amount, method: x.method, paid_at: x.paid_at, receipt_no: x.receipt_no, status: x.status, void_reason: x.void_reason, note: x.note }));
    const invoices = inv.map((i) => ({ id: i.id, amount: i.amount, discount: i.discount, dueDate: i.due_date, status: i.status, period: i.period }));
    const pays = payments.map((x) => ({ id: x.id, amount: x.amount, status: x.status as "ok" | "void" }));
    const alloc = allocateFifo(invoices, pays);
    money = {
      debt: debtOn(invoices, pays, todayTashkent()),
      balance: balance(invoices, pays),
      invoices: alloc.invoices.reverse(),
      payments,
    };
  }
  // RLS let audit rows through with audit.read, or student-scoped rows with students.read.
  const seeAll = can(ctx.perms, "audit.read");
  const seeStudent = can(ctx.perms, "students.read");
  const history: Student360["history"] = d.audit_logs
    .filter((a) => a.student_id === id && (seeAll || seeStudent))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
    .slice(0, 60)
    .map((a) => ({ id: a.id, action: a.action, entity: a.entity, before: a.before, after: a.after, created_at: a.created_at, actor: byId(d.users, a.actor_id)?.full_name ?? null }));
  return { s, parent, enrollments, attendance, stats, money, history };
}
