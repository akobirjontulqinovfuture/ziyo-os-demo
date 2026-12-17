import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { audit, byId, mutate, newId, nowIso, type Payment } from "@/lib/store";
import { getContext, need, rateLimit } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { paymentCreate, uuid, expenseCreate } from "@/lib/validation";

export type PaymentDone = { id: string; receiptNo: number; amount: number; duplicate: boolean };

const snap = (row: object) => ({ ...row }) as Record<string, unknown>;

/**
 * Takes a payment in one transaction. The client sends an idempotency key generated when the window opened,
 * so a double tap, a retry after a timeout or a resubmitted form can never record the money twice.
 */
export async function recordPayment(_: unknown, form: FormData): Promise<Result<PaymentDone>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payments.write");
    const f = paymentCreate.parse({
      studentId: form.get("studentId"),
      amount: form.get("amount"),
      method: form.get("method") || "cash",
      note: form.get("note") || undefined,
      idempotencyKey: form.get("idempotencyKey"),
    });
    if (!(await rateLimit("pay:" + ctx.userId, 60, 60))) throw new Error("rate_limited");
    const res = mutate((d): PaymentDone => {
      if (!byId(d.students, f.studentId)) throw new Error("student_not_found");
      const prev = d.payments.find((p) => p.idempotency_key === f.idempotencyKey);
      if (prev) {
        if (prev.student_id !== f.studentId || prev.amount !== f.amount) throw new Error("idempotency_mismatch");
        return { id: prev.id, receiptNo: prev.receipt_no, amount: prev.amount, duplicate: true };
      }
      const row: Payment = {
        id: newId(d, "y"), student_id: f.studentId, amount: f.amount, method: f.method, paid_at: nowIso(), received_by: ctx.userId,
        note: f.note ?? null, receipt_no: ++d.org.receipt_seq, idempotency_key: f.idempotencyKey, status: "ok", void_reason: null, voided_by: null, voided_at: null,
      };
      d.payments.push(row);
      audit(d, "payments", "insert", row.id, row.student_id, null, snap(row));
      return { id: row.id, receiptNo: row.receipt_no, amount: row.amount, duplicate: false };
    });
    revalidatePath("/app", "layout");
    return res;
  });
}

/** Voids a payment (never deletes). The reason and the actor land in the audit log. */
export async function voidPayment(paymentId: string, reason: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const f = z.object({ id: uuid, reason: z.string().trim().min(3, "reason").max(300) }).parse({ id: paymentId, reason });
    const isUndo = f.reason === "undo";
    if (!isUndo) need(ctx, "payments.void");
    mutate((d) => {
      // Undo right after taking a payment is allowed for the person who took it, within 2 minutes (app.undo_payment).
      const p = byId(d.payments, f.id);
      const recent = !!p && p.status === "ok" && p.received_by === ctx.userId && Date.parse(p.paid_at) > Date.now() - 2 * 60_000;
      if (!p || p.status !== "ok" || (isUndo && !recent)) throw new Error(isUndo ? "undo_expired" : "not_found");
      const before = snap(p);
      p.status = "void";
      p.void_reason = isUndo ? "Bekor qilindi (Undo)" : f.reason;
      p.voided_by = ctx.userId;
      p.voided_at = nowIso();
      audit(d, "payments", "update", p.id, p.student_id, before, snap(p));
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function createExpense(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "expenses.write");
    const f = expenseCreate.parse({ category: form.get("category"), amount: form.get("amount"), spentOn: form.get("spentOn"), note: form.get("note") || undefined });
    const r = mutate((d) => {
      const row = { id: newId(d, "x"), category: f.category, amount: f.amount, spent_on: f.spentOn, note: f.note ?? null, created_by: ctx.userId, created_at: nowIso() };
      d.expenses.push(row);
      audit(d, "expenses", "insert", row.id, null, null, snap(row));
      return { id: row.id };
    });
    revalidatePath("/app/finance");
    return r;
  });
}

export async function deleteExpense(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "expenses.write");
    const eid = uuid.parse(id);
    const found = mutate((d) => {
      const e = byId(d.expenses, eid);
      if (!e) return false;
      d.expenses = d.expenses.filter((x) => x.id !== eid);
      for (const w of d.payroll) if (w.expense_id === eid) w.expense_id = null; // on delete set null
      audit(d, "expenses", "delete", e.id, null, snap(e), null);
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app/finance");
    return null;
  });
}

/** Changes the discount on one open invoice (audited). */
export async function setInvoiceDiscount(invoiceId: string, discount: number): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "payments.write");
    const f = z.object({ id: uuid, discount: z.number().int().min(0).max(1_000_000_000) }).parse({ id: invoiceId, discount });
    const found = mutate((d) => {
      const i = byId(d.invoices, f.id);
      if (!i) return false;
      if (f.discount < 0) throw new Error("invalid");
      const before = snap(i);
      i.discount = Math.min(f.discount, i.amount);
      if (JSON.stringify(before) !== JSON.stringify(i)) audit(d, "invoices", "update", i.id, i.student_id, before, snap(i));
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}
