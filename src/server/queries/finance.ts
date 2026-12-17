import { byId, studentGroupNames, studentDebt, type DB } from "@/lib/store";

export type Debtor = { id: string; full_name: string; phone: string | null; debt: number; oldest: string; groups: string | null; parent_phone: string | null };

/** Per-student debt as of a date: invoices due by then minus all payments, oldest unpaid due date (FIFO). Biggest first. */
export function debtors(d: DB, today: string): Debtor[] {
  const out: Debtor[] = [];
  const ids = new Set(d.invoices.map((i) => i.student_id));
  for (const s of d.students) {
    if (s.archived_at || !ids.has(s.id)) continue;
    const x = studentDebt(d, s.id, today);
    if (x.debt <= 0 || !x.oldest) continue;
    out.push({ id: s.id, full_name: s.full_name, phone: s.phone, debt: x.debt, oldest: x.oldest, groups: studentGroupNames(d, s.id), parent_phone: byId(d.parents, s.parent_id)?.phone ?? null });
  }
  return out.sort((a, b) => b.debt - a.debt);
}
