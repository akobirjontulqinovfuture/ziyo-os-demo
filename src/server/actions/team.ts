import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { asUser } from "@/lib/db";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { name, optionalPhone, optionalUuid, uuid } from "@/lib/validation";
import { sanitizeRolePermissions, type RoleKey } from "@/lib/permissions";
import { addMonths, computePayroll, monthStart } from "@/lib/money";
import { todayTashkent } from "@/lib/time";

export async function inviteMember(_: unknown, form: FormData): Promise<Result<{ status: "added" | "invited" }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const d = z
      .object({ email: z.string().trim().toLowerCase().email("email"), role: z.enum(["admin", "teacher", "accountant", "director"]), teacherId: optionalUuid })
      .parse({ email: form.get("email"), role: form.get("role"), teacherId: form.get("teacherId") || null });
    const [r] = await asUser(ctx.userId, (q) => q<{ s: "added" | "invited" }>("select app.invite_member($1, $2, $3, $4) as s", [ctx.org.id, d.email, d.role, d.teacherId]));
    revalidatePath("/app/team");
    return { status: r.s };
  });
}

export async function changeMemberRole(membershipId: string, role: RoleKey): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const d = z.object({ id: uuid, role: z.enum(["admin", "teacher", "accountant", "director"]) }).parse({ id: membershipId, role });
    const rows = await asUser(ctx.userId, (q) =>
      q("update memberships set role_id = (select id from roles where org_id = $2 and key = $3) where id = $1 and org_id = $2 and user_id is distinct from $4 returning id", [d.id, ctx.org.id, d.role, ctx.userId]),
    );
    if (!rows.length) throw new Error("forbidden");
    revalidatePath("/app/team");
    return null;
  });
}

export async function removeMember(membershipId: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const rows = await asUser(ctx.userId, (q) => q("delete from memberships where id = $1 and org_id = $2 and user_id is distinct from $3 returning id", [uuid.parse(membershipId), ctx.org.id, ctx.userId]));
    if (!rows.length) throw new Error("forbidden");
    revalidatePath("/app/team");
    return null;
  });
}

export async function saveRolePermissions(role: RoleKey, perms: string[]): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const clean = sanitizeRolePermissions(role, perms);
    await asUser(ctx.userId, (q) => q("update roles set permissions = $3 where org_id = $1 and key = $2", [ctx.org.id, role, clean]));
    revalidatePath("/app/team");
    return null;
  });
}

const teacherSchema = z.object({
  id: optionalUuid,
  fullName: name,
  phone: optionalPhone,
  salaryType: z.enum(["fixed", "percent", "per_lesson"]),
  salaryValue: z.coerce.number().int().min(0).max(1_000_000_000),
});

export async function saveTeacher(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const raw = String(form.get("salaryValue") ?? "0").replace(/\D/g, "");
    const d = teacherSchema.parse({ id: form.get("id") || null, fullName: form.get("fullName"), phone: form.get("phone") || undefined, salaryType: form.get("salaryType"), salaryValue: raw || 0 });
    if (d.salaryType === "percent" && d.salaryValue > 100) throw new Error("invalid");
    const [r] = await asUser(ctx.userId, (q) =>
      d.id
        ? q<{ id: string }>("update teachers set full_name=$3, phone=$4, salary_type=$5, salary_value=$6 where id=$1 and org_id=$2 returning id", [d.id, ctx.org.id, d.fullName, d.phone, d.salaryType, d.salaryValue])
        : q<{ id: string }>("insert into teachers (org_id, full_name, phone, salary_type, salary_value) values ($1,$2,$3,$4,$5) returning id", [ctx.org.id, d.fullName, d.phone, d.salaryType, d.salaryValue]),
    );
    if (!r) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return r;
  });
}

export type PayrollLine = { teacherId: string; name: string; type: string; value: number; collected: number; lessonsHeld: number; amount: number; paid: boolean; payrollId: string | null };

/** Calculates the month's pay for every teacher from real data and stores draft rows (paid rows are kept as they are). */
export async function calculatePayroll(period?: string): Promise<Result<PayrollLine[]>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payroll.write");
    const p = monthStart(period && /^\d{4}-\d{2}-01$/.test(period) ? period : todayTashkent());
    const next = addMonths(p, 1);
    const lines = await asUser(ctx.userId, async (q) => {
      const teachers = await q<{ id: string; full_name: string; salary_type: "fixed" | "percent" | "per_lesson"; salary_value: number }>(
        "select id, full_name, salary_type, salary_value from teachers where org_id = $1 and active order by full_name", [ctx.org.id]);
      const collected = await q<{ teacher_id: string; sum: number }>(
        `select g.teacher_id, coalesce(sum(p.amount), 0)::bigint as sum
           from payments p
           join lateral (select e.group_id from enrollments e where e.student_id = p.student_id order by e.active desc, e.created_at desc limit 1) le on true
           join groups g on g.id = le.group_id
          where p.org_id = $1 and p.status = 'ok' and p.paid_at >= $2::date and p.paid_at < $3::date and g.teacher_id is not null
          group by g.teacher_id`, [ctx.org.id, p, next]);
      const held = await q<{ teacher_id: string; n: number }>(
        `select l.teacher_id, count(*)::int as n from lessons l
          where l.org_id = $1 and l.date >= $2::date and l.date < $3::date and l.status = 'scheduled'
            and exists (select 1 from attendance a where a.lesson_id = l.id) group by l.teacher_id`, [ctx.org.id, p, next]);
      const out: PayrollLine[] = [];
      for (const t of teachers) {
        const basis = { collected: collected.find((c) => c.teacher_id === t.id)?.sum ?? 0, lessonsHeld: held.find((h) => h.teacher_id === t.id)?.n ?? 0 };
        const amount = computePayroll({ type: t.salary_type, value: t.salary_value }, basis);
        const [row] = await q<{ id: string; paid_at: string | null; amount: number }>(
          `insert into payroll (org_id, teacher_id, period, amount, basis) values ($1,$2,$3,$4,$5)
           on conflict (teacher_id, period) do update set amount = case when payroll.paid_at is null then excluded.amount else payroll.amount end,
             basis = case when payroll.paid_at is null then excluded.basis else payroll.basis end
           returning id, paid_at, amount`,
          [ctx.org.id, t.id, p, amount, JSON.stringify({ ...basis, type: t.salary_type, value: t.salary_value })],
        );
        out.push({ teacherId: t.id, name: t.full_name, type: t.salary_type, value: t.salary_value, ...basis, amount: row.amount, paid: !!row.paid_at, payrollId: row.id });
      }
      return out;
    });
    revalidatePath("/app/team");
    return lines;
  });
}

/** Marks a payroll row paid and books it as a salary expense in the same transaction. */
export async function payPayroll(payrollId: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payroll.write");
    need(ctx, "expenses.write");
    const id = uuid.parse(payrollId);
    await asUser(ctx.userId, async (q) => {
      const [row] = await q<{ amount: number; paid_at: string | null; name: string; period: string }>(
        "select p.amount, p.paid_at, t.full_name as name, p.period from payroll p join teachers t on t.id = p.teacher_id where p.id = $1 and p.org_id = $2 for update",
        [id, ctx.org.id],
      );
      if (!row) throw new Error("not_found");
      if (row.paid_at) throw new Error("already_paid");
      if (row.amount <= 0) throw new Error("invalid");
      const [e] = await q<{ id: string }>(
        "insert into expenses (org_id, category, amount, spent_on, note, created_by) values ($1, 'salary', $2, current_date, $3, $4) returning id",
        [ctx.org.id, row.amount, "Ish haqi: " + row.name + " (" + row.period.slice(0, 7) + ")", ctx.userId],
      );
      await q("update payroll set paid_at = now(), expense_id = $3 where id = $1 and org_id = $2", [id, ctx.org.id, e.id]);
    });
    revalidatePath("/app", "layout");
    return null;
  });
}
