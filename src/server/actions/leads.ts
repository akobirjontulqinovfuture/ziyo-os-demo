import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { mutate, newId, nowIso, audit, byId } from "@/lib/store";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { leadCreate, optionalUuid, uuid } from "@/lib/validation";
import { enroll, type FlowStep } from "@/server/domain";

const stage = z.enum(["new", "contacted", "trial", "won", "lost"]);

export async function createLead(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    const p = leadCreate.parse({ fullName: form.get("fullName"), phone: form.get("phone"), courseId: form.get("courseId") || null, source: form.get("source") || undefined, note: form.get("note") || undefined });
    const nextAt = form.get("nextContactAt") ? new Date(String(form.get("nextContactAt"))).toISOString() : null;
    const r = mutate((d) => {
      const positions = d.leads.filter((l) => l.stage === "new").map((l) => l.position);
      const position = positions.length ? Math.min(...positions) - 1 : 0;
      const id = newId(d, "d");
      const now = nowIso();
      d.leads.push({ id, full_name: p.fullName, phone: p.phone, course_id: p.courseId, source: p.source ?? null, stage: "new", position, next_contact_at: nextAt, last_contact_at: null, note: p.note ?? null, lost_reason: null, student_id: null, created_at: now, updated_at: now });
      return { id };
    });
    revalidatePath("/app", "layout");
    return r;
  });
}

/** Drag-and-drop or keyboard move between columns. "won" goes through convertLead instead. */
export async function moveLead(id: string, to: z.infer<typeof stage>, position: number): Promise<Result<{ from: string; position: number }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    const p = z.object({ id: uuid, to: stage, position: z.number().finite() }).parse({ id, to, position });
    if (p.to === "won") throw new Error("use_convert");
    const out = mutate((d) => {
      const lead = byId(d.leads, p.id);
      if (!lead) throw new Error("not_found");
      if (lead.stage === "won") throw new Error("lead_converted");
      const prev = { from: lead.stage as string, position: lead.position };
      const now = nowIso();
      lead.stage = p.to;
      lead.position = p.position;
      lead.updated_at = now;
      if (p.to !== "new") lead.last_contact_at = now;
      return prev;
    });
    revalidatePath("/app/leads");
    revalidatePath("/app");
    return out;
  });
}

export async function updateLead(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    const p = z
      .object({ id: uuid, note: z.string().trim().max(2000).optional(), nextContactAt: z.string().optional(), courseId: optionalUuid, lostReason: z.string().trim().max(200).optional() })
      .parse({ id: form.get("id"), note: form.get("note") ?? undefined, nextContactAt: form.get("nextContactAt") ?? undefined, courseId: form.get("courseId") || null, lostReason: form.get("lostReason") || undefined });
    const next = p.nextContactAt ? new Date(p.nextContactAt) : null;
    if (next && Number.isNaN(next.getTime())) throw new Error("invalid");
    mutate((d) => {
      const lead = byId(d.leads, p.id);
      if (!lead) return;
      lead.note = p.note ?? null;
      lead.next_contact_at = next?.toISOString() ?? null;
      lead.course_id = p.courseId;
      if (p.lostReason != null) lead.lost_reason = p.lostReason;
      lead.updated_at = nowIso();
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

/** One click: lead -> student (name and phone carried over) -> group -> Ziyo Flow. */
export async function convertLead(leadId: string, groupId: string | null): Promise<Result<{ studentId: string; steps: FlowStep[] }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    need(ctx, "students.write");
    const p = z.object({ id: uuid, g: optionalUuid }).parse({ id: leadId, g: groupId });
    const out = mutate((d) => {
      const lead = byId(d.leads, p.id);
      if (!lead) throw new Error("not_found");
      if (lead.student_id) throw new Error("lead_converted");
      const sid = newId(d, "s");
      const student = { id: sid, parent_id: null, full_name: lead.full_name, phone: lead.phone, birth_date: null, notes: lead.note, status: "active" as const, source: lead.source ? "lead:" + lead.source : "lead", created_at: nowIso(), archived_at: null };
      d.students.push(student);
      audit(d, "students", "insert", sid, sid, null, { ...student });
      const steps: FlowStep[] = p.g ? enroll(d, sid, p.g) : ["profile"];
      const now = nowIso();
      lead.stage = "won";
      lead.student_id = sid;
      lead.updated_at = now;
      lead.next_contact_at = null;
      return { studentId: sid, steps };
    });
    revalidatePath("/app", "layout");
    return out;
  });
}
