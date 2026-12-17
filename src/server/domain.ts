import type { Q } from "@/lib/db";
import { addMonths, dueDateFor, formatUZS, monthStart, percentDiscount, prorate } from "@/lib/money";
import { addDays, lessonDates } from "@/lib/schedule";
import { todayTashkent } from "@/lib/time";

export type Flows = { enroll_invoice: boolean; enroll_welcome: boolean; monthly_invoices: boolean; absence_notice: boolean; debt_reminder: boolean };
export type Settings = { flows: Flows; payment_due_day: number; work_start: string; work_end: string; contact_phone: string | null; contact_telegram: string | null; address: string | null; locale: string };

export async function getSettings(q: Q, orgId: string): Promise<Settings> {
  const [s] = await q<Settings>(
    "select flows, payment_due_day, to_char(work_start, 'HH24:MI') as work_start, to_char(work_end, 'HH24:MI') as work_end, contact_phone, contact_telegram, address, locale from organization_settings where org_id = $1",
    [orgId],
  );
  return s;
}

/** Materialises lessons for active groups in [from, to]. Idempotent (unique group_id + origin_date). */
export async function ensureLessons(q: Q, orgId: string, from: string, to: string) {
  await q(
    `insert into lessons (org_id, group_id, teacher_id, room_id, origin_date, date, start_time, duration_min)
     select g.org_id, g.id, g.teacher_id, g.room_id, d::date, d::date, g.start_time, g.duration_min
       from groups g cross join generate_series($2::date, $3::date, interval '1 day') d
      where g.org_id = $1 and not g.archived and d::date >= g.start_date
        and extract(isodow from d)::smallint = any (g.days)
     on conflict (group_id, origin_date) do nothing`,
    [orgId, from, to],
  );
}

/** After a group's days/time/teacher/room change: drop untouched future lessons and rebuild them. */
export async function rebuildFutureLessons(q: Q, orgId: string, groupId: string) {
  const today = todayTashkent();
  await q(
    `delete from lessons l where l.group_id = $1 and l.date > $2 and l.date = l.origin_date and l.status = 'scheduled'
        and not exists (select 1 from attendance a where a.lesson_id = l.id)`,
    [groupId, today],
  );
  await ensureLessons(q, orgId, addDays(today, 1), addDays(today, 28));
}

type GroupPrice = { id: string; name: string; days: number[]; start_time: string; price: number; start_date: string; org_name: string };

export type FlowStep = "profile" | "group" | "invoice" | "schedule" | "message";

/**
 * Ziyo Flow for a new enrolment: links the student to the group, issues the first (prorated) invoice,
 * makes sure the schedule exists and prepares a welcome message for the parent to confirm.
 * Each step after "group" respects the org's flow switches.
 */
export async function enroll(q: Q, orgId: string, userId: string, studentId: string, groupId: string, discountPercent = 0): Promise<FlowStep[]> {
  const steps: FlowStep[] = ["profile"];
  const settings = await getSettings(q, orgId);
  const [g] = await q<GroupPrice>(
    `select g.id, g.name, g.days, to_char(g.start_time, 'HH24:MI') as start_time, coalesce(g.price_override, c.price) as price, g.start_date, o.name as org_name
       from groups g join courses c on c.id = g.course_id join organizations o on o.id = g.org_id where g.id = $1 and g.org_id = $2`,
    [groupId, orgId],
  );
  if (!g) throw new Error("group_not_found");
  const [{ enrolled, capacity }] = await q<{ enrolled: number; capacity: number }>(
    "select (select count(*)::int from enrollments where group_id = $1 and active) as enrolled, capacity from groups where id = $1",
    [groupId],
  );
  if (enrolled >= capacity) throw new Error("group_full");

  const today = todayTashkent();
  const start = g.start_date > today ? g.start_date : today;
  const [e] = await q<{ id: string }>(
    "insert into enrollments (org_id, student_id, group_id, start_date, discount_percent) values ($1, $2, $3, $4, $5) returning id",
    [orgId, studentId, groupId, start, discountPercent],
  );
  steps.push("group");

  if (settings.flows.enroll_invoice && g.price > 0) {
    const period = monthStart(start);
    const monthEnd = addDays(addMonths(period, 1), -1);
    const total = lessonDates(g.days, period, monthEnd).length;
    const remaining = lessonDates(g.days, start, monthEnd).length;
    const amount = start === period ? g.price : prorate(g.price, remaining, total);
    if (amount > 0) {
      const discount = percentDiscount(amount, discountPercent);
      const due = [dueDateFor(period, settings.payment_due_day), addDays(start, 3)].sort()[1];
      await q("insert into invoices (org_id, student_id, enrollment_id, period, amount, discount, due_date) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing", [orgId, studentId, e.id, period, amount, discount, due]);
      steps.push("invoice");
    }
  }

  await ensureLessons(q, orgId, today, addDays(today, 28));
  steps.push("schedule");

  if (settings.flows.enroll_welcome) {
    const [st] = await q<{ full_name: string; parent_id: string | null }>("select full_name, parent_id from students where id = $1", [studentId]);
    if (st?.parent_id) {
      const days = g.days.map((d) => ["", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"][d]).join(", ");
      const body =
        "Assalomu alaykum! " + st.full_name + " «" + g.name + "» guruhiga qabul qilindi.\n" +
        "Darslar: " + days + ", " + g.start_time + ".\n" +
        "Oylik to‘lov: " + formatUZS(g.price - percentDiscount(g.price, discountPercent)) + ".\n" + g.org_name;
      await q("insert into notifications (org_id, kind, parent_id, student_id, body, created_by) values ($1, 'welcome', $2, $3, $4, $5)", [orgId, st.parent_id, studentId, body, userId]);
      steps.push("message");
    }
  }
  return steps;
}

/** Issues this month's invoices for every active enrolment that started before the month. Idempotent. */
export async function ensureMonthlyInvoices(q: Q, orgId: string, period = monthStart(todayTashkent())) {
  const s = await getSettings(q, orgId);
  if (!s.flows.monthly_invoices) return 0;
  const due = dueDateFor(period, s.payment_due_day);
  const rows = await q<{ id: string }>(
    `insert into invoices (org_id, student_id, enrollment_id, period, amount, discount, due_date)
     select e.org_id, e.student_id, e.id, $2::date, p.price,
            least(p.price, ceil(floor(p.price * e.discount_percent / 100.0) / 1000.0) * 1000)::bigint, $3::date
       from enrollments e
       join groups g on g.id = e.group_id
       join courses c on c.id = g.course_id
       cross join lateral (select coalesce(g.price_override, c.price) as price) p
       join students s on s.id = e.student_id
      where e.org_id = $1 and e.active and e.start_date < $2::date and s.status = 'active' and s.archived_at is null and p.price > 0
     on conflict do nothing
     returning id`,
    [orgId, period, due],
  );
  return rows.length;
}

/** Find-or-create a parent by phone, so siblings share one parent and one portal link. */
export async function upsertParent(q: Q, orgId: string, phone: string, name?: string | null): Promise<string> {
  const [p] = await q<{ id: string }>(
    `insert into parents (org_id, phone, full_name) values ($1, $2, nullif($3, ''))
     on conflict (org_id, phone) do update set full_name = coalesce(nullif(excluded.full_name, ''), parents.full_name)
     returning id`,
    [orgId, phone, name ?? ""],
  );
  return p.id;
}
