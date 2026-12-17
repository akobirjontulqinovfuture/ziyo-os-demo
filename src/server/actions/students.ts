import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { asUser } from "@/lib/db";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { optionalPhone, optionalUuid, studentCreate, uuid, isoDate } from "@/lib/validation";
import { enroll, upsertParent, type FlowStep } from "@/server/domain";
import { debtOn } from "@/lib/money";
import { todayTashkent } from "@/lib/time";

export async function createStudent(_: unknown, form: FormData): Promise<Result<{ id: string; steps: FlowStep[]; duplicateOf?: { id: string; name: string } }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const data = studentCreate.parse({
      fullName: form.get("fullName"),
      phone: form.get("phone") || undefined,
      groupId: form.get("groupId") || null,
      parentPhone: form.get("parentPhone") || undefined,
      parentName: form.get("parentName") || undefined,
    });
    const force = form.get("force") === "1";
    return asUser(ctx.userId, async (q) => {
      if (data.phone && !force) {
        const [dup] = await q<{ id: string; full_name: string }>("select id, full_name from students where org_id = $1 and phone = $2 and archived_at is null limit 1", [ctx.org.id, data.phone]);
        if (dup) return { id: "", steps: [], duplicateOf: { id: dup.id, name: dup.full_name } };
      }
      const parentId = data.parentPhone ? await upsertParent(q, ctx.org.id, data.parentPhone, data.parentName) : null;
      const [s] = await q<{ id: string }>("insert into students (org_id, full_name, phone, parent_id, source) values ($1,$2,$3,$4,'manual') returning id", [ctx.org.id, data.fullName, data.phone, parentId]);
      const steps: FlowStep[] = data.groupId ? await enroll(q, ctx.org.id, ctx.userId, s.id, data.groupId) : ["profile"];
      revalidatePath("/app", "layout");
      return { id: s.id, steps };
    });
  });
}

export async function updateStudent(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const d = z
      .object({
        id: uuid,
        fullName: z.string().trim().min(2, "name").max(120, "name"),
        phone: optionalPhone,
        birthDate: z.preprocess((v) => (v ? v : null), isoDate.nullable()),
        status: z.enum(["active", "paused", "left"]),
        parentPhone: optionalPhone,
        parentName: z.string().trim().max(120).optional(),
      })
      .parse({
        id: form.get("id"),
        fullName: form.get("fullName"),
        phone: form.get("phone") || undefined,
        birthDate: form.get("birthDate"),
        status: form.get("status") || "active",
        parentPhone: form.get("parentPhone") || undefined,
        parentName: form.get("parentName") || undefined,
      });
    await asUser(ctx.userId, async (q) => {
      const parentId = d.parentPhone ? await upsertParent(q, ctx.org.id, d.parentPhone, d.parentName) : null;
      await q("update students set full_name = $3, phone = $4, birth_date = $5, status = $6, parent_id = coalesce($7, parent_id) where id = $1 and org_id = $2", [d.id, ctx.org.id, d.fullName, d.phone, d.birthDate, d.status, parentId]);
    });
    revalidatePath("/app/student?id=" + d.id);
    return null;
  });
}

export async function saveNote(studentId: string, notes: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const d = z.object({ id: uuid, notes: z.string().max(4000) }).parse({ id: studentId, notes });
    await asUser(ctx.userId, (q) => q("update students set notes = $3 where id = $1 and org_id = $2", [d.id, ctx.org.id, d.notes]));
    revalidatePath("/app/student?id=" + d.id);
    return null;
  });
}

export async function archiveStudent(studentId: string, undo = false): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const id = uuid.parse(studentId);
    await asUser(ctx.userId, async (q) => {
      await q(`update students set archived_at = ${undo ? "null" : "now()"}, status = ${undo ? "'active'" : "'left'"} where id = $1 and org_id = $2`, [id, ctx.org.id]);
      if (!undo) await q("update enrollments set active = false, end_date = current_date where student_id = $1 and active", [id]);
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function enrollStudent(studentId: string, groupId: string, discountPercent = 0): Promise<Result<FlowStep[]>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const d = z.object({ s: uuid, g: uuid, p: z.number().int().min(0).max(100) }).parse({ s: studentId, g: groupId, p: discountPercent });
    const steps = await asUser(ctx.userId, (q) => enroll(q, ctx.org.id, ctx.userId, d.s, d.g, d.p));
    revalidatePath("/app", "layout");
    return steps;
  });
}

export async function leaveGroup(enrollmentId: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const id = uuid.parse(enrollmentId);
    await asUser(ctx.userId, (q) => q("update enrollments set active = false, end_date = current_date where id = $1 and org_id = $2", [id, ctx.org.id]));
    revalidatePath("/app", "layout");
    return null;
  });
}

export type StudentHit = { id: string; name: string; phone: string | null; debt: number; groups: string };

/** Student picker for the payment window: name or phone, with today's debt. */
export async function findStudents(query: string, onlyId?: string): Promise<StudentHit[]> {
  const ctx = await getContext();
  const qtext = query.trim().slice(0, 60);
  const id = optionalUuid.safeParse(onlyId ?? null).data ?? null;
  if (!id && qtext.length < 1) return [];
  const digits = qtext.replace(/\D/g, "");
  return asUser(ctx.userId, async (q) => {
    const rows = await q<{ id: string; full_name: string; phone: string | null; groups: string | null }>(
      `select s.id, s.full_name, s.phone,
              (select string_agg(g.name, ', ') from enrollments e join groups g on g.id = e.group_id where e.student_id = s.id and e.active) as groups
         from students s
        where s.org_id = $1 and s.archived_at is null
          and ($4::uuid is not null and s.id = $4 or $4::uuid is null and (s.full_name ilike '%' || $2 || '%' or ($3 <> '' and replace(s.phone, '+', '') like '%' || $3 || '%')))
        order by s.full_name limit 8`,
      [ctx.org.id, qtext, digits.length >= 3 ? digits : "", id],
    );
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const inv = await q<{ student_id: string; id: string; amount: number; discount: number; due_date: string; status: "ok" | "void" }>(
      "select student_id, id, amount, discount, due_date, status from invoices where student_id = any($1)", [ids]).catch(() => []);
    const pay = await q<{ student_id: string; id: string; amount: number; status: "ok" | "void" }>(
      "select student_id, id, amount, status from payments where student_id = any($1)", [ids]).catch(() => []);
    const today = todayTashkent();
    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      phone: r.phone,
      groups: r.groups ?? "",
      debt: debtOn(
        inv.filter((i) => i.student_id === r.id).map((i) => ({ id: i.id, amount: i.amount, discount: i.discount, dueDate: i.due_date, status: i.status })),
        pay.filter((p) => p.student_id === r.id),
        today,
      ),
    }));
  });
}
