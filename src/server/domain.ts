// Domain rules shared by actions and loaders, on the in-memory store. Mutating helpers take the DB handed out by mutate().
import { addMonths, dueDateFor, formatUZS, monthStart, percentDiscount, prorate } from "@/lib/money";
import { addDays, lessonDates } from "@/lib/schedule";
import { todayTashkent } from "@/lib/time";
import { attendanceByLesson, byId, db, ensureLessonsIn, enrolledCount, groupPrice, newId, nowIso, audit, saveQuiet, StoreError, type DB } from "@/lib/store";

export type Flows = DB["settings"]["flows"];
export type Settings = { flows: Flows; payment_due_day: number; work_start: string; work_end: string; contact_phone: string | null; contact_telegram: string | null; address: string | null; locale: string };

export function getSettings(d: DB = db()): Settings {
  const s = d.settings;
  return { flows: { ...s.flows }, payment_due_day: s.payment_due_day, work_start: s.work_start, work_end: s.work_end, contact_phone: s.contact_phone, contact_telegram: s.contact_telegram, address: s.address, locale: s.locale };
}

/** Materialises lessons for active groups in [from, to]. Idempotent. Call inside mutate(). */
export function ensureLessons(d: DB, from: string, to: string) {
  ensureLessonsIn(d, from, to);
}

/** After a group's days/time/teacher/room change: drop untouched future lessons and rebuild them. Call inside mutate(). */
export function rebuildFutureLessons(d: DB, groupId: string) {
  const today = todayTashkent();
  const marked = attendanceByLesson(d);
  d.lessons = d.lessons.filter((l) => !(l.group_id === groupId && l.date > today && l.date === l.origin_date && l.status === "scheduled" && !marked.has(l.id)));
  ensureLessonsIn(d, addDays(today, 1), addDays(today, 28));
}

export type FlowStep = "profile" | "group" | "invoice" | "schedule" | "message";

/** Ziyo Flow for a new enrolment (see production docs). Call inside mutate(). */
export function enroll(d: DB, studentId: string, groupId: string, discountPercent = 0): FlowStep[] {
  const steps: FlowStep[] = ["profile"];
  const settings = d.settings;
  const g = byId(d.groups, groupId);
  if (!g) throw new Error("group_not_found");
  if (enrolledCount(d, groupId) >= g.capacity) throw new Error("group_full");
  const price = groupPrice(d, g);
  const today = todayTashkent();
  const start = g.start_date > today ? g.start_date : today;
  if (d.enrollments.some((e) => e.student_id === studentId && e.group_id === groupId && e.active)) throw new StoreError("23505");
  const eid = newId(d, "e");
  const enr = { id: eid, student_id: studentId, group_id: groupId, start_date: start, end_date: null, discount_percent: discountPercent, active: true, created_at: nowIso() };
  d.enrollments.push(enr);
  audit(d, "enrollments", "insert", eid, studentId, null, { group_id: groupId, start_date: start, discount_percent: discountPercent });
  steps.push("group");

  if (settings.flows.enroll_invoice && price > 0) {
    const period = monthStart(start);
    const monthEnd = addDays(addMonths(period, 1), -1);
    const total = lessonDates(g.days, period, monthEnd).length;
    const remaining = lessonDates(g.days, start, monthEnd).length;
    const amount = start === period ? price : prorate(price, remaining, total);
    if (amount > 0) {
      const discount = percentDiscount(amount, discountPercent);
      const due = [dueDateFor(period, settings.payment_due_day), addDays(start, 3)].sort()[1];
      if (!d.invoices.some((i) => i.enrollment_id === eid && i.period === period)) {
        const iid = newId(d, "i");
        d.invoices.push({ id: iid, student_id: studentId, enrollment_id: eid, period, amount, discount, due_date: due, status: "ok", created_at: nowIso() });
        audit(d, "invoices", "insert", iid, studentId, null, { period, amount, discount, due_date: due });
      }
      steps.push("invoice");
    }
  }

  ensureLessonsIn(d, today, addDays(today, 28));
  steps.push("schedule");

  if (settings.flows.enroll_welcome) {
    const st = byId(d.students, studentId);
    if (st?.parent_id) {
      const days = g.days.map((x) => ["", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"][x]).join(", ");
      const body =
        "Assalomu alaykum! " + st.full_name + " «" + g.name + "» guruhiga qabul qilindi.\n" +
        "Darslar: " + days + ", " + g.start_time + ".\n" +
        "Oylik to‘lov: " + formatUZS(price - percentDiscount(price, discountPercent)) + ".\n" + d.org.name;
      d.notifications.push({ id: newId(d, "n"), kind: "welcome", channel: "telegram", parent_id: st.parent_id, student_id: studentId, body, status: "draft", error: null, created_by: d.user_id, created_at: nowIso(), sent_at: null });
      steps.push("message");
    }
  }
  return steps;
}

/** Issues this month's invoices for every active enrolment that started before the month. Idempotent. Call inside mutate(). */
export function ensureMonthlyInvoices(d: DB, period = monthStart(todayTashkent())): number {
  if (!d.settings.flows.monthly_invoices) return 0;
  const due = dueDateFor(period, d.settings.payment_due_day);
  let n = 0;
  for (const e of d.enrollments) {
    if (!e.active || e.start_date >= period) continue;
    const s = byId(d.students, e.student_id);
    if (!s || s.status !== "active" || s.archived_at) continue;
    const g = byId(d.groups, e.group_id);
    if (!g) continue;
    const price = groupPrice(d, g);
    if (price <= 0 || d.invoices.some((i) => i.enrollment_id === e.id && i.period === period)) continue;
    const discount = Math.min(price, Math.ceil(Math.floor((price * e.discount_percent) / 100) / 1000) * 1000);
    const iid = newId(d, "i");
    d.invoices.push({ id: iid, student_id: e.student_id, enrollment_id: e.id, period, amount: price, discount, due_date: due, status: "ok", created_at: nowIso() });
    audit(d, "invoices", "insert", iid, e.student_id, null, { period, amount: price, discount, due_date: due });
    n++;
  }
  return n;
}

/** Find-or-create a parent by phone, so siblings share one parent and one portal link. Call inside mutate(). */
export function upsertParent(d: DB, phone: string, name?: string | null): string {
  const p = d.parents.find((x) => x.phone === phone);
  if (p) { if (name) p.full_name = name; return p.id; }
  const id = newId(d, "p");
  d.parents.push({ id, full_name: name || null, phone, telegram_chat_id: null, telegram_opt_in: false, telegram_link_code: null, portal_token_hash: null, created_at: nowIso() });
  return id;
}

/** For loaders: makes sure the coming four weeks of lessons and this month's invoices exist. Saves without re-render. */
export function ensureCurrent() {
  const d = db();
  const before = d.lessons.length + d.invoices.length;
  const today = todayTashkent();
  ensureLessonsIn(d, today, addDays(today, 28));
  ensureMonthlyInvoices(d);
  if (d.lessons.length + d.invoices.length !== before) saveQuiet();
}
