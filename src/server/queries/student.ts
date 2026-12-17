import { asUser } from "@/lib/db";
import { can } from "@/lib/permissions";
import { allocateFifo, debtOn, balance, type InvoiceState } from "@/lib/money";
import { todayTashkent } from "@/lib/time";
import type { Ctx } from "@/server/context";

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
  return asUser(ctx.userId, async (q) => {
    const [s] = await q<Student360["s"]>(
      "select id, full_name, phone, birth_date, status, notes, source, created_at, parent_id from students where id = $1 and org_id = $2",
      [id, ctx.org.id],
    );
    if (!s) return null;
    const [parent] = s.parent_id
      ? await q<NonNullable<Student360["parent"]>>(
          "select id, full_name, phone, telegram_opt_in, portal_token_hash is not null as has_portal from parents where id = $1",
          [s.parent_id],
        )
      : [];
    const enrollments = await q<Student360["enrollments"][number]>(
      `select e.id, g.id as group_id, g.name as group, c.name as course, g.days, to_char(g.start_time, 'HH24:MI') as start, t.full_name as teacher,
              e.start_date, e.discount_percent, coalesce(g.price_override, c.price) as price
         from enrollments e join groups g on g.id = e.group_id join courses c on c.id = g.course_id left join teachers t on t.id = g.teacher_id
        where e.student_id = $1 and e.active order by e.created_at`,
      [id],
    );
    const attendance = await q<Student360["attendance"][number]>(
      `select l.date, g.name as group, a.status, a.grade, a.comment from attendance a join lessons l on l.id = a.lesson_id join groups g on g.id = l.group_id
        where a.student_id = $1 order by l.date desc, l.start_time desc limit 40`,
      [id],
    );
    const recent = attendance.filter((a) => a.date >= new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
    const grades = attendance.map((a) => a.grade).filter((g): g is number => g != null);
    const stats = {
      present: recent.filter((a) => a.status === "present" || a.status === "late").length,
      total: recent.filter((a) => a.status !== "excused").length,
      avgGrade: grades.length ? Math.round((grades.reduce((x, y) => x + y, 0) / grades.length) * 10) / 10 : null,
    };
    let money: Student360["money"] = null;
    if (can(ctx.perms, "payments.read")) {
      const inv = await q<{ id: string; amount: number; discount: number; due_date: string; status: "ok" | "void"; period: string }>(
        "select id, amount, discount, due_date, status, period from invoices where student_id = $1 order by due_date", [id]);
      const payments = await q<NonNullable<Student360["money"]>["payments"][number]>(
        "select id, amount, method, paid_at, receipt_no, status, void_reason, note from payments where student_id = $1 order by paid_at desc", [id]);
      const invoices = inv.map((i) => ({ id: i.id, amount: i.amount, discount: i.discount, dueDate: i.due_date, status: i.status, period: i.period }));
      const alloc = allocateFifo(invoices, payments.map((p) => ({ id: p.id, amount: p.amount, status: p.status as "ok" | "void" })));
      money = {
        debt: debtOn(invoices, payments.map((p) => ({ id: p.id, amount: p.amount, status: p.status as "ok" | "void" })), todayTashkent()),
        balance: balance(invoices, payments.map((p) => ({ id: p.id, amount: p.amount, status: p.status as "ok" | "void" }))),
        invoices: alloc.invoices.reverse(),
        payments,
      };
    }
    const history = await q<Student360["history"][number]>(
      `select a.id, a.action, a.entity, a.before, a.after, a.created_at, u.full_name as actor
         from audit_logs a left join users u on u.id = a.actor_id
        where a.student_id = $1 and a.org_id = $2 order by a.created_at desc limit 60`,
      [id, ctx.org.id],
    );
    return { s, parent: parent ?? null, enrollments, attendance, stats, money, history };
  });
}
