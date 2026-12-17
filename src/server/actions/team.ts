import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { audit, byId, mutate, newId, nowIso, tashkentDate, StoreError, type DB } from "@/lib/store";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { name, optionalPhone, optionalUuid, uuid } from "@/lib/validation";
import { sanitizeRolePermissions, type RoleKey } from "@/lib/permissions";
import { addMonths, computePayroll, monthStart } from "@/lib/money";
import { todayTashkent } from "@/lib/time";

const snap = (row: object) => ({ ...row }) as Record<string, unknown>;

/** Port of app.invite_member. Call inside mutate(). */
function inviteMemberIn(d: DB, email: string, role: string, teacherId: string | null): "added" | "invited" {
  if (!["admin", "teacher", "accountant", "director"].includes(role)) throw new Error("invalid");
  const r = d.roles.find((x) => x.key === role);
  if (!r) throw new Error("invalid");
  if (teacherId !== null && !byId(d.teachers, teacherId)) throw new Error("invalid");
  const em = email.trim().toLowerCase();
  const u = d.users.find((x) => (x.email ?? "").toLowerCase() === em);
  if (u) {
    if (d.memberships.some((m) => m.user_id === u.id)) throw new Error("duplicate");
    const id = newId(d, "m");
    const row = { id, user_id: u.id, role_id: r.id, invite_email: null, invite_token_hash: null, status: "active" as const, created_at: nowIso() };
    d.memberships.push(row);
    audit(d, "memberships", "insert", id, null, null, snap(row));
    if (teacherId !== null) {
      const t = byId(d.teachers, teacherId)!;
      if (d.teachers.some((x) => x.id !== t.id && x.user_id === u.id)) throw new StoreError("23505");
      const before = snap(t);
      t.user_id = u.id;
      audit(d, "teachers", "update", t.id, null, before, snap(t));
    }
    return "added";
  }
  if (d.memberships.some((m) => m.status === "invited" && (m.invite_email ?? "").toLowerCase() === em)) throw new StoreError("23505");
  const id = newId(d, "m");
  // memberships.teacher_link has no column in the store; the invited teacher's link cannot be kept until sign-up.
  const row = { id, user_id: null, role_id: r.id, invite_email: em, invite_token_hash: null, status: "invited" as const, created_at: nowIso() };
  d.memberships.push(row);
  audit(d, "memberships", "insert", id, null, null, snap(row));
  return "invited";
}

export async function inviteMember(_: unknown, form: FormData): Promise<Result<{ status: "added" | "invited" }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const f = z
      .object({ email: z.string().trim().toLowerCase().email("email"), role: z.enum(["admin", "teacher", "accountant", "director"]), teacherId: optionalUuid })
      .parse({ email: form.get("email"), role: form.get("role"), teacherId: form.get("teacherId") || null });
    const s = mutate((d) => inviteMemberIn(d, f.email, f.role, f.teacherId ?? null));
    revalidatePath("/app/team");
    return { status: s };
  });
}

export async function changeMemberRole(membershipId: string, role: RoleKey): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const f = z.object({ id: uuid, role: z.enum(["admin", "teacher", "accountant", "director"]) }).parse({ id: membershipId, role });
    const ok = mutate((d) => {
      const m = d.memberships.find((x) => x.id === f.id && x.user_id !== ctx.userId);
      if (!m) return false;
      const r = d.roles.find((x) => x.key === f.role);
      if (!r) return false;
      const before = snap(m);
      m.role_id = r.id;
      if (JSON.stringify(before) !== JSON.stringify(m)) audit(d, "memberships", "update", m.id, null, before, snap(m));
      return true;
    });
    if (!ok) throw new Error("forbidden");
    revalidatePath("/app/team");
    return null;
  });
}

export async function removeMember(membershipId: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const id = uuid.parse(membershipId);
    const ok = mutate((d) => {
      const m = d.memberships.find((x) => x.id === id && x.user_id !== ctx.userId);
      if (!m) return false;
      d.memberships = d.memberships.filter((x) => x.id !== id);
      audit(d, "memberships", "delete", m.id, null, snap(m), null);
      return true;
    });
    if (!ok) throw new Error("forbidden");
    revalidatePath("/app/team");
    return null;
  });
}

export async function saveRolePermissions(role: RoleKey, perms: string[]): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "team.write");
    const clean = sanitizeRolePermissions(role, perms);
    mutate((d) => {
      const r = d.roles.find((x) => x.key === role);
      if (r) r.permissions = [...clean];
    });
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
    const f = teacherSchema.parse({ id: form.get("id") || null, fullName: form.get("fullName"), phone: form.get("phone") || undefined, salaryType: form.get("salaryType"), salaryValue: raw || 0 });
    if (f.salaryType === "percent" && f.salaryValue > 100) throw new Error("invalid");
    const r = mutate((d): { id: string } | undefined => {
      if (f.id) {
        const t = byId(d.teachers, f.id);
        if (!t) return undefined;
        const before = snap(t);
        t.full_name = f.fullName; t.phone = f.phone ?? null; t.salary_type = f.salaryType; t.salary_value = f.salaryValue;
        if (JSON.stringify(before) !== JSON.stringify(t)) audit(d, "teachers", "update", t.id, null, before, snap(t));
        return { id: t.id };
      }
      const row = { id: newId(d, "t"), user_id: null, full_name: f.fullName, phone: f.phone ?? null, salary_type: f.salaryType, salary_value: f.salaryValue, active: true, created_at: nowIso() };
      d.teachers.push(row);
      audit(d, "teachers", "insert", row.id, null, null, snap(row));
      return { id: row.id };
    });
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
    const lines = mutate((d) => {
      const teachers = d.teachers.filter((t) => t.active).sort((a, b) => a.full_name.localeCompare(b.full_name));
      const collected = new Map<string, number>();
      for (const pay of d.payments) {
        if (pay.status !== "ok") continue;
        const day = tashkentDate(pay.paid_at);
        if (day < p || day >= next) continue;
        const le = d.enrollments
          .filter((e) => e.student_id === pay.student_id)
          .sort((a, b) => (a.active === b.active ? (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0) : a.active ? -1 : 1))[0];
        if (!le) continue;
        const g = byId(d.groups, le.group_id);
        if (!g?.teacher_id) continue;
        collected.set(g.teacher_id, (collected.get(g.teacher_id) ?? 0) + pay.amount);
      }
      const marked = new Set(d.attendance.map((a) => a.lesson_id));
      const held = new Map<string, number>();
      for (const l of d.lessons) {
        if (l.date < p || l.date >= next || l.status !== "scheduled" || !l.teacher_id || !marked.has(l.id)) continue;
        held.set(l.teacher_id, (held.get(l.teacher_id) ?? 0) + 1);
      }
      const out: PayrollLine[] = [];
      for (const t of teachers) {
        const basis = { collected: collected.get(t.id) ?? 0, lessonsHeld: held.get(t.id) ?? 0 };
        const amount = computePayroll({ type: t.salary_type, value: t.salary_value }, basis);
        const full = { ...basis, type: t.salary_type, value: t.salary_value };
        let row = d.payroll.find((w) => w.teacher_id === t.id && w.period === p);
        if (!row) {
          row = { id: newId(d, "w"), teacher_id: t.id, period: p, amount, basis: full, paid_at: null, expense_id: null, created_at: nowIso() };
          d.payroll.push(row);
          audit(d, "payroll", "insert", row.id, null, null, snap(row));
        } else if (!row.paid_at) {
          const before = snap(row);
          row.amount = amount;
          row.basis = full;
          if (JSON.stringify(before) !== JSON.stringify(row)) audit(d, "payroll", "update", row.id, null, before, snap(row));
        }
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
    mutate((d) => {
      const w = byId(d.payroll, id);
      const t = w ? byId(d.teachers, w.teacher_id) : undefined;
      if (!w || !t) throw new Error("not_found");
      if (w.paid_at) throw new Error("already_paid");
      if (w.amount <= 0) throw new Error("invalid");
      const ex = { id: newId(d, "x"), category: "salary", amount: w.amount, spent_on: todayTashkent(), note: "Ish haqi: " + t.full_name + " (" + w.period.slice(0, 7) + ")", created_by: ctx.userId, created_at: nowIso() };
      d.expenses.push(ex);
      audit(d, "expenses", "insert", ex.id, null, null, snap(ex));
      const before = snap(w);
      w.paid_at = nowIso();
      w.expense_id = ex.id;
      audit(d, "payroll", "update", w.id, null, before, snap(w));
    });
    revalidatePath("/app", "layout");
    return null;
  });
}
