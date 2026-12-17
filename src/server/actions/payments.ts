import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { asUser } from "@/lib/db";
import { getContext, need, rateLimit } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { paymentCreate, uuid, expenseCreate } from "@/lib/validation";

export type PaymentDone = { id: string; receiptNo: number; amount: number; duplicate: boolean };

/**
 * Takes a payment in one transaction. The client sends an idempotency key generated when the window opened,
 * so a double tap, a retry after a timeout or a resubmitted form can never record the money twice.
 */
export async function recordPayment(_: unknown, form: FormData): Promise<Result<PaymentDone>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payments.write");
    const d = paymentCreate.parse({
      studentId: form.get("studentId"),
      amount: form.get("amount"),
      method: form.get("method") || "cash",
      note: form.get("note") || undefined,
      idempotencyKey: form.get("idempotencyKey"),
    });
    if (!(await rateLimit("pay:" + ctx.userId, 60, 60))) throw new Error("rate_limited");
    const res = await asUser(ctx.userId, async (q) => {
      // Lock the student row so concurrent payments for the same student serialise.
      const [st] = await q<{ id: string }>("select id from students where id = $1 and org_id = $2 for update", [d.studentId, ctx.org.id]);
      if (!st) throw new Error("student_not_found");
      const inserted = await q<{ id: string; receipt_no: number; amount: number }>(
        `insert into payments (org_id, student_id, amount, method, note, idempotency_key, received_by)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (org_id, idempotency_key) do nothing
         returning id, receipt_no, amount`,
        [ctx.org.id, d.studentId, d.amount, d.method, d.note ?? null, d.idempotencyKey, ctx.userId],
      );
      if (inserted[0]) return { id: inserted[0].id, receiptNo: inserted[0].receipt_no, amount: inserted[0].amount, duplicate: false };
      const [prev] = await q<{ id: string; receipt_no: number; amount: number; student_id: string }>(
        "select id, receipt_no, amount, student_id from payments where org_id = $1 and idempotency_key = $2",
        [ctx.org.id, d.idempotencyKey],
      );
      if (prev.student_id !== d.studentId || prev.amount !== d.amount) throw new Error("idempotency_mismatch");
      return { id: prev.id, receiptNo: prev.receipt_no, amount: prev.amount, duplicate: true };
    });
    revalidatePath("/app", "layout");
    return res;
  });
}

/** Voids a payment (never deletes). The reason and the actor land in the audit log via trigger. */
export async function voidPayment(paymentId: string, reason: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const d = z.object({ id: uuid, reason: z.string().trim().min(3, "reason").max(300) }).parse({ id: paymentId, reason });
    const isUndo = d.reason === "undo";
    if (!isUndo) need(ctx, "payments.void");
    await asUser(ctx.userId, async (q) => {
      // Undo right after taking a payment is allowed for the person who took it, within 2 minutes.
      const cond = isUndo ? "and received_by = $3 and paid_at > now() - interval '2 minutes'" : "and $3::uuid is not null";
      const rows = await q(
        `update payments set status = 'void', void_reason = $4, voided_by = $3, voided_at = now()
          where id = $1 and org_id = $2 and status = 'ok' ${cond} returning id`,
        [d.id, ctx.org.id, ctx.userId, isUndo ? "Bekor qilindi (Undo)" : d.reason],
      );
      if (rows.length === 0) throw new Error(isUndo ? "undo_expired" : "not_found");
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function createExpense(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "expenses.write");
    const d = expenseCreate.parse({ category: form.get("category"), amount: form.get("amount"), spentOn: form.get("spentOn"), note: form.get("note") || undefined });
    const [r] = await asUser(ctx.userId, (q) =>
      q<{ id: string }>("insert into expenses (org_id, category, amount, spent_on, note, created_by) values ($1,$2,$3,$4,$5,$6) returning id", [ctx.org.id, d.category, d.amount, d.spentOn, d.note ?? null, ctx.userId]),
    );
    revalidatePath("/app/finance");
    return r;
  });
}

export async function deleteExpense(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "expenses.write");
    const rows = await asUser(ctx.userId, (q) => q("delete from expenses where id = $1 and org_id = $2 returning id", [uuid.parse(id), ctx.org.id]));
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app/finance");
    return null;
  });
}

/** Changes the discount on one open invoice (audited). */
export async function setInvoiceDiscount(invoiceId: string, discount: number): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payments.write");
    const d = z.object({ id: uuid, discount: z.number().int().min(0).max(1_000_000_000) }).parse({ id: invoiceId, discount });
    const rows = await asUser(ctx.userId, (q) => q("update invoices set discount = least($3, amount) where id = $1 and org_id = $2 returning id", [d.id, ctx.org.id, d.discount]));
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}
