import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { audit, byId, db, mutate, newId, nowIso, studentGroupNames, StoreError, type DB } from "@/lib/store";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { optionalPhone, optionalUuid, studentCreate, uuid, isoDate } from "@/lib/validation";
import { enroll, upsertParent, type FlowStep } from "@/server/domain";
import { debtOn } from "@/lib/money";
import { todayTashkent } from "@/lib/time";

const snap = (row: object) => ({ ...row }) as Record<string, unknown>;
const changed = (a: object, b: object) => JSON.stringify(a) !== JSON.stringify(b);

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
    if (data.phone && !force) {
      const dup = db().students.find((s) => s.phone === data.phone && s.archived_at === null);
      if (dup) return { id: "", steps: [], duplicateOf: { id: dup.id, name: dup.full_name } };
    }
    const res = mutate((d) => {
      const parentId = data.parentPhone ? upsertParent(d, data.parentPhone, data.parentName) : null;
      const id = newId(d, "s");
      const row = { id, parent_id: parentId, full_name: data.fullName, phone: data.phone ?? null, birth_date: null, notes: null, status: "active" as const, source: "manual", created_at: nowIso(), archived_at: null };
      d.students.push(row);
      audit(d, "students", "insert", id, id, null, snap(row));
      const steps: FlowStep[] = data.groupId ? enroll(d, id, data.groupId) : ["profile"];
      return { id, steps };
    });
    revalidatePath("/app", "layout");
    return res;
  });
}

export async function updateStudent(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const f = z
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
    mutate((d) => {
      const parentId = f.parentPhone ? upsertParent(d, f.parentPhone, f.parentName) : null;
      const s = byId(d.students, f.id);
      if (!s) return;
      const before = snap(s);
      s.full_name = f.fullName;
      s.phone = f.phone ?? null;
      s.birth_date = f.birthDate;
      s.status = f.status;
      s.parent_id = parentId ?? s.parent_id;
      if (changed(before, s)) audit(d, "students", "update", s.id, s.id, before, snap(s));
    });
    revalidatePath("/app/student?id=" + f.id);
    return null;
  });
}

export async function saveNote(studentId: string, notes: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const f = z.object({ id: uuid, notes: z.string().max(4000) }).parse({ id: studentId, notes });
    mutate((d) => {
      const s = byId(d.students, f.id);
      if (!s) return;
      const before = snap(s);
      s.notes = f.notes;
      if (changed(before, s)) audit(d, "students", "update", s.id, s.id, before, snap(s));
    });
    revalidatePath("/app/student?id=" + f.id);
    return null;
  });
}

function endEnrollment(d: DB, e: DB["enrollments"][number], today: string) {
  const before = snap(e);
  e.active = false;
  e.end_date = today;
  if (e.end_date < e.start_date) throw new StoreError("23514");
  audit(d, "enrollments", "update", e.id, e.student_id, before, snap(e));
}

export async function archiveStudent(studentId: string, undo = false): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const id = uuid.parse(studentId);
    mutate((d) => {
      const s = byId(d.students, id);
      if (s) {
        const before = snap(s);
        s.archived_at = undo ? null : nowIso();
        s.status = undo ? "active" : "left";
        if (changed(before, s)) audit(d, "students", "update", s.id, s.id, before, snap(s));
      }
      if (!undo) {
        const today = todayTashkent();
        for (const e of d.enrollments) if (e.student_id === id && e.active) endEnrollment(d, e, today);
      }
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function enrollStudent(studentId: string, groupId: string, discountPercent = 0): Promise<Result<FlowStep[]>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const f = z.object({ s: uuid, g: uuid, p: z.number().int().min(0).max(100) }).parse({ s: studentId, g: groupId, p: discountPercent });
    const steps = mutate((d) => enroll(d, f.s, f.g, f.p));
    revalidatePath("/app", "layout");
    return steps;
  });
}

export async function leaveGroup(enrollmentId: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const id = uuid.parse(enrollmentId);
    mutate((d) => {
      const e = byId(d.enrollments, id);
      if (e) endEnrollment(d, e, todayTashkent());
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export type StudentHit = { id: string; name: string; phone: string | null; debt: number; groups: string };

/** Student picker for the payment window: name or phone, with today's debt. */
export async function findStudents(query: string, onlyId?: string): Promise<StudentHit[]> {
  await getContext();
  const qtext = query.trim().slice(0, 60);
  const id = optionalUuid.safeParse(onlyId ?? null).data ?? null;
  if (!id && qtext.length < 1) return [];
  const digits = qtext.replace(/\D/g, "");
  const pd = digits.length >= 3 ? digits : "";
  const d = db();
  const needle = qtext.toLowerCase();
  const rows = d.students
    .filter((s) => s.archived_at === null && (id ? s.id === id : s.full_name.toLowerCase().includes(needle) || (pd !== "" && (s.phone ?? "").replace(/\+/g, "").includes(pd))))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .slice(0, 8);
  const today = todayTashkent();
  return rows.map((r) => ({
    id: r.id,
    name: r.full_name,
    phone: r.phone,
    groups: studentGroupNames(d, r.id) ?? "",
    debt: debtOn(
      d.invoices.filter((i) => i.student_id === r.id).map((i) => ({ id: i.id, amount: i.amount, discount: i.discount, dueDate: i.due_date, status: i.status })),
      d.payments.filter((p) => p.student_id === r.id),
      today,
    ),
  }));
}
