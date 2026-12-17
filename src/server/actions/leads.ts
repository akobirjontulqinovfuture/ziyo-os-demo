import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { asUser } from "@/lib/db";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { leadCreate, optionalUuid, uuid } from "@/lib/validation";
import { enroll, type FlowStep } from "@/server/domain";

const stage = z.enum(["new", "contacted", "trial", "won", "lost"]);

export async function createLead(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    const d = leadCreate.parse({ fullName: form.get("fullName"), phone: form.get("phone"), courseId: form.get("courseId") || null, source: form.get("source") || undefined, note: form.get("note") || undefined });
    const nextAt = form.get("nextContactAt") ? new Date(String(form.get("nextContactAt"))).toISOString() : null;
    const [r] = await asUser(ctx.userId, (q) =>
      q<{ id: string }>(
        `insert into leads (org_id, full_name, phone, course_id, source, note, next_contact_at, position)
         values ($1,$2,$3,$4,$5,$6,$7, coalesce((select min(position) - 1 from leads where org_id = $1 and stage = 'new'), 0)) returning id`,
        [ctx.org.id, d.fullName, d.phone, d.courseId, d.source ?? null, d.note ?? null, nextAt],
      ),
    );
    revalidatePath("/app", "layout");
    return r;
  });
}

/** Drag-and-drop or keyboard move between columns. "won" goes through convertLead instead. */
export async function moveLead(id: string, to: z.infer<typeof stage>, position: number): Promise<Result<{ from: string; position: number }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "leads.write");
    const d = z.object({ id: uuid, to: stage, position: z.number().finite() }).parse({ id, to, position });
    if (d.to === "won") throw new Error("use_convert");
    const out = await asUser(ctx.userId, async (q) => {
      const [prev] = await q<{ stage: string; position: number }>("select stage, position from leads where id = $1 and org_id = $2", [d.id, ctx.org.id]);
      if (!prev) throw new Error("not_found");
      if (prev.stage === "won") throw new Error("lead_converted");
      await q(
        "update leads set stage = $3::app.lead_stage, position = $4, updated_at = now(), last_contact_at = case when $3::app.lead_stage <> 'new' then now() else last_contact_at end where id = $1 and org_id = $2",
        [d.id, ctx.org.id, d.to, d.position],
      );
      return { from: prev.stage, position: prev.position };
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
    const d = z
      .object({ id: uuid, note: z.string().trim().max(2000).optional(), nextContactAt: z.string().optional(), courseId: optionalUuid, lostReason: z.string().trim().max(200).optional() })
      .parse({ id: form.get("id"), note: form.get("note") ?? undefined, nextContactAt: form.get("nextContactAt") ?? undefined, courseId: form.get("courseId") || null, lostReason: form.get("lostReason") || undefined });
    const next = d.nextContactAt ? new Date(d.nextContactAt) : null;
    if (next && Number.isNaN(next.getTime())) throw new Error("invalid");
    await asUser(ctx.userId, (q) =>
      q("update leads set note = $3, next_contact_at = $4, course_id = $5, lost_reason = coalesce($6, lost_reason), updated_at = now() where id = $1 and org_id = $2", [
        d.id, ctx.org.id, d.note ?? null, next?.toISOString() ?? null, d.courseId, d.lostReason ?? null,
      ]),
    );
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
    const d = z.object({ id: uuid, g: optionalUuid }).parse({ id: leadId, g: groupId });
    const out = await asUser(ctx.userId, async (q) => {
      const [lead] = await q<{ full_name: string; phone: string; note: string | null; student_id: string | null; source: string | null }>(
        "select full_name, phone, note, student_id, source from leads where id = $1 and org_id = $2 for update",
        [d.id, ctx.org.id],
      );
      if (!lead) throw new Error("not_found");
      if (lead.student_id) throw new Error("lead_converted");
      const [s] = await q<{ id: string }>(
        "insert into students (org_id, full_name, phone, notes, source) values ($1,$2,$3,$4,$5) returning id",
        [ctx.org.id, lead.full_name, lead.phone, lead.note, lead.source ? "lead:" + lead.source : "lead"],
      );
      const steps: FlowStep[] = d.g ? await enroll(q, ctx.org.id, ctx.userId, s.id, d.g) : ["profile"];
      await q("update leads set stage = 'won', student_id = $3, updated_at = now(), next_contact_at = null where id = $1 and org_id = $2", [d.id, ctx.org.id, s.id]);
      return { studentId: s.id, steps };
    });
    revalidatePath("/app", "layout");
    return out;
  });
}
