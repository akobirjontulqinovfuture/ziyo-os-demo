// Money math. Everything is whole UZS in integers (so'm has no minor unit in practice).
// Pure functions: the server uses them, and the unit tests pin their behaviour.

export type Invoice = { id: string; amount: number; discount: number; dueDate: string; status?: "ok" | "void" };
export type Payment = { id: string; amount: number; status?: "ok" | "void" };

export function assertSafeInt(n: number, label = "amount"): number {
  if (!Number.isSafeInteger(n)) throw new Error(label + "_not_integer");
  return n;
}

/** "1 250 000" / "1,250,000" / "1250000 so'm" -> 1250000. Returns null for anything that is not a whole positive number. */
export function parseUZS(input: string | number): number | null {
  if (typeof input === "number") return Number.isSafeInteger(input) && input >= 0 ? input : null;
  const cleaned = input.replace(/so['ʻ’]?m|sum|uzs/gi, "").replace(/[\s,_'.\u00a0\u202f]/g, "");
  if (!/^\d{1,13}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) ? n : null;
}

/** 1250000 -> "1 250 000 so'm" (narrow no-break spaces so it never wraps mid-number). */
export function formatUZS(n: number, withUnit = true): string {
  const sign = n < 0 ? "−" : "";
  const digits = Math.abs(Math.trunc(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return sign + digits + (withUnit ? "\u00a0so'm" : "");
}

/** Percentage discount on a price, rounded to the nearest 1 000 so'm in the student's favour (down). */
export function percentDiscount(price: number, percent: number): number {
  assertSafeInt(price, "price");
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Error("bad_percent");
  if (percent === 0) return 0;
  const raw = Math.floor((price * percent) / 100);
  const rounded = Math.ceil(raw / 1000) * 1000;
  return Math.min(price, rounded);
}

/** First-month proration by remaining lessons: price * remaining / total, rounded down to 1 000. */
export function prorate(price: number, remainingLessons: number, totalLessons: number): number {
  assertSafeInt(price, "price");
  if (totalLessons <= 0) return price;
  const r = Math.max(0, Math.min(remainingLessons, totalLessons));
  return Math.floor((price * r) / totalLessons / 1000) * 1000;
}

export const net = (i: Invoice) => i.amount - i.discount;

export type InvoiceState = Invoice & { net: number; paid: number; left: number; state: "paid" | "partial" | "unpaid" };

/**
 * Pays invoices oldest-first with the student's payments (void ones ignored).
 * Returns each invoice's paid/left and the unused credit (advance).
 */
export function allocateFifo(invoices: Invoice[], payments: Payment[]): { invoices: InvoiceState[]; credit: number } {
  let pool = payments.filter((p) => p.status !== "void").reduce((s, p) => s + assertSafeInt(p.amount), 0);
  const sorted = invoices
    .filter((i) => i.status !== "void")
    .slice()
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.id < b.id ? -1 : 1));
  const out: InvoiceState[] = sorted.map((i) => {
    const n = net(i);
    const paid = Math.min(n, pool);
    pool -= paid;
    const left = n - paid;
    return { ...i, net: n, paid, left, state: left === 0 ? "paid" : paid > 0 ? "partial" : "unpaid" };
  });
  return { invoices: out, credit: pool };
}

/** Debt today: what is due by 'today' minus everything paid. Never negative. */
export function debtOn(invoices: Invoice[], payments: Payment[], today: string): number {
  const due = invoices.filter((i) => i.status !== "void" && i.dueDate <= today).reduce((s, i) => s + net(i), 0);
  const paid = payments.filter((p) => p.status !== "void").reduce((s, p) => s + p.amount, 0);
  return Math.max(0, due - paid);
}

/** Overall balance (positive = owes for issued invoices incl. future ones, negative = advance). */
export function balance(invoices: Invoice[], payments: Payment[]): number {
  const total = invoices.filter((i) => i.status !== "void").reduce((s, i) => s + net(i), 0);
  const paid = payments.filter((p) => p.status !== "void").reduce((s, p) => s + p.amount, 0);
  return total - paid;
}

export type SalaryRule = { type: "fixed" | "percent" | "per_lesson"; value: number };

/** Teacher pay for a month: fixed sum, percent of money collected from their groups, or rate x lessons held. */
export function computePayroll(rule: SalaryRule, basis: { collected: number; lessonsHeld: number }): number {
  assertSafeInt(rule.value, "salary_value");
  switch (rule.type) {
    case "fixed":
      return rule.value;
    case "percent":
      if (rule.value > 100) throw new Error("bad_percent");
      return Math.floor((basis.collected * rule.value) / 100 / 1000) * 1000;
    case "per_lesson":
      return rule.value * Math.max(0, basis.lessonsHeld);
  }
}

export function profit(income: number, expenses: number) {
  return income - expenses;
}

/** "2026-12-17" -> "2026-12-01" */
export function monthStart(isoDate: string): string {
  return isoDate.slice(0, 7) + "-01";
}

/** Due date inside a month for a given due day (clamped to the month length). */
export function dueDateFor(period: string, dueDay: number): string {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const d = Math.min(Math.max(1, dueDay), last);
  return period.slice(0, 8) + String(d).padStart(2, "0");
}

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}
