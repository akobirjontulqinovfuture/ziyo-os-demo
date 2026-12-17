// Test rejim data layer: a tiny in-memory database (plain arrays of rows) persisted to localStorage.
// Rows keep the column names of the full version's Postgres tables (snake_case), minus org_id (one centre).
// Dates are "YYYY-MM-DD", times "HH:MM", instants ISO 8601 strings. Everything is synchronous and small.
import { notifyChange } from "@/demo/live";

export type Flows = { enroll_invoice: boolean; enroll_welcome: boolean; monthly_invoices: boolean; absence_notice: boolean; debt_reminder: boolean };
export type Org = { id: string; name: string; phone: string | null; is_demo: boolean; onboarding_step: number; receipt_seq: number; created_at: string };
export type OrgSettings = { locale: string; payment_due_day: number; contact_phone: string | null; contact_telegram: string | null; address: string | null; flows: Flows; work_start: string; work_end: string };
export type User = { id: string; email: string; full_name: string | null; phone: string | null; created_at: string };
export type Role = { id: string; key: "director" | "admin" | "accountant" | "teacher"; permissions: string[] };
export type Membership = { id: string; user_id: string | null; role_id: string; invite_email: string | null; invite_token_hash: string | null; status: "active" | "invited" | "disabled"; created_at: string };
export type Teacher = { id: string; user_id: string | null; full_name: string; phone: string | null; salary_type: "fixed" | "percent" | "per_lesson"; salary_value: number; active: boolean; created_at: string };
export type Room = { id: string; name: string; capacity: number; created_at: string };
export type Course = { id: string; name: string; price: number; duration_months: number | null; active: boolean; created_at: string };
export type Group = { id: string; course_id: string; teacher_id: string | null; room_id: string | null; name: string; capacity: number; days: number[]; start_time: string; duration_min: number; start_date: string; price_override: number | null; archived: boolean; created_at: string };
export type Parent = { id: string; full_name: string | null; phone: string; telegram_chat_id: number | null; telegram_opt_in: boolean; telegram_link_code: string | null; portal_token_hash: string | null; created_at: string };
export type Student = { id: string; parent_id: string | null; full_name: string; phone: string | null; birth_date: string | null; notes: string | null; status: "active" | "paused" | "left"; source: string | null; created_at: string; archived_at: string | null };
export type Enrollment = { id: string; student_id: string; group_id: string; start_date: string; end_date: string | null; discount_percent: number; active: boolean; created_at: string };
export type Lesson = { id: string; group_id: string; teacher_id: string | null; room_id: string | null; origin_date: string; date: string; start_time: string; duration_min: number; status: "scheduled" | "cancelled"; note: string | null; created_at: string };
export type Attendance = { id: string; lesson_id: string; student_id: string; status: "present" | "absent" | "late" | "excused"; grade: number | null; comment: string | null; marked_by: string | null; marked_at: string };
export type Invoice = { id: string; student_id: string; enrollment_id: string | null; period: string; amount: number; discount: number; due_date: string; status: "ok" | "void"; created_at: string };
export type Payment = { id: string; student_id: string; amount: number; method: "cash" | "card" | "transfer" | "click" | "payme"; paid_at: string; received_by: string | null; note: string | null; receipt_no: number; idempotency_key: string | null; status: "ok" | "void"; void_reason: string | null; voided_by: string | null; voided_at: string | null };
export type Expense = { id: string; category: string; amount: number; spent_on: string; note: string | null; created_by: string | null; created_at: string };
export type Payroll = { id: string; teacher_id: string; period: string; amount: number; basis: Record<string, unknown>; paid_at: string | null; expense_id: string | null; created_at: string };
export type Lead = { id: string; full_name: string; phone: string; course_id: string | null; source: string | null; stage: "new" | "contacted" | "trial" | "won" | "lost"; position: number; next_contact_at: string | null; last_contact_at: string | null; note: string | null; lost_reason: string | null; student_id: string | null; created_at: string; updated_at: string };
export type Task = { id: string; title: string; due_at: string | null; assignee_id: string | null; rule_key: string | null; snoozed_until: string | null; done_at: string | null; created_by: string | null; created_at: string };
export type Notification = { id: string; kind: string; channel: string; parent_id: string | null; student_id: string | null; body: string; status: "draft" | "sent" | "failed" | "skipped"; error: string | null; created_by: string | null; created_at: string; sent_at: string | null };
export type AuditLog = { id: number; actor_id: string | null; action: "insert" | "update" | "delete"; entity: string; entity_id: string | null; student_id: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string };

export type DB = {
  v: string; day: string; seq: number; audit_seq: number; user_id: string;
  org: Org; settings: OrgSettings;
  users: User[]; roles: Role[]; memberships: Membership[];
  teachers: Teacher[]; rooms: Room[]; courses: Course[]; groups: Group[];
  parents: Parent[]; students: Student[]; enrollments: Enrollment[];
  lessons: Lesson[]; attendance: Attendance[];
  invoices: Invoice[]; payments: Payment[]; expenses: Expense[]; payroll: Payroll[];
  leads: Lead[]; tasks: Task[]; notifications: Notification[]; audit_logs: AuditLog[];
};

/** Bump when the seed or row shapes change: every browser then rebuilds its test centre once. */
export const STORE_VERSION = "ls-2";
const KEY = "ziyo-test-db";

function tashkentToday() {
  return new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
}

let state: DB | null = null;

// Saved column-wise ({ c: keys, r: rows of values }) so each key is written once: about half the size.
type Packed = Record<string, unknown>;
function pack(s: DB): Packed {
  const out: Packed = {};
  for (const [k, v] of Object.entries(s)) {
    if (Array.isArray(v) && v.length && typeof v[0] === "object") {
      const c = Object.keys(v[0] as object);
      out[k] = { c, r: (v as Record<string, unknown>[]).map((row) => c.map((key) => row[key])) };
    } else out[k] = v;
  }
  return out;
}
function unpack(p: Packed): DB {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    const t = v as { c?: string[]; r?: unknown[][] };
    if (t && typeof t === "object" && Array.isArray(t.c) && Array.isArray(t.r)) out[k] = t.r.map((row) => Object.fromEntries(t.c!.map((key, i) => [key, row[i]])));
    else out[k] = v;
  }
  return out as DB;
}

function load(): DB {
  if (typeof window === "undefined") throw new Error("store_server");
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = unpack(JSON.parse(raw));
      if (s && s.v === STORE_VERSION && s.day === tashkentToday()) return s;
    }
  } catch {}
  return fresh();
}

function fresh(): DB {
  // Lazy require keeps the generator out of the first paint path only logically; it is small either way.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildSeed } = require("./store-seed") as typeof import("./store-seed");
  const s = buildSeed();
  s.v = STORE_VERSION;
  s.day = tashkentToday();
  persist(s);
  return s;
}

function persist(s: DB) {
  try { localStorage.setItem(KEY, JSON.stringify(pack(s))); } catch (e) { console.warn("[store] save failed", e); }
}

/** The whole database (read-only by convention; change it only inside mutate()). */
export function db(): DB {
  if (!state) state = load();
  return state;
}

/** Runs a change, saves it and tells mounted pages to reload. On error nothing is kept. */
export function mutate<T>(fn: (d: DB) => T): T {
  const d = db();
  const snapshot = JSON.stringify(d);
  try {
    const out = fn(d);
    persist(d);
    notifyChange();
    return out;
  } catch (e) {
    state = JSON.parse(snapshot) as DB;
    throw e;
  }
}

/** Saves without telling pages to reload (for idempotent top-ups done while loading). */
export function saveQuiet() { if (state) persist(state); }

/** Throws away this browser's data and builds a fresh test centre. */
export function resetStore() {
  try { localStorage.removeItem(KEY); } catch {}
  state = fresh();
  notifyChange();
}

/** Short unique id, e.g. "s1f". */
export function newId(d: DB, prefix: string): string {
  d.seq += 1;
  return prefix + d.seq.toString(36);
}

export const nowIso = () => new Date().toISOString();

/** Appends an audit row like the Postgres audit trigger did. */
export function audit(d: DB, entity: string, action: AuditLog["action"], entityId: string | null, studentId: string | null, before: object | null, after: object | null, at = nowIso()) {
  d.audit_seq += 1;
  d.audit_logs.push({ id: d.audit_seq, actor_id: d.user_id, action, entity, entity_id: entityId, student_id: studentId, before: before as Record<string, unknown> | null, after: after as Record<string, unknown> | null, created_at: at });
}

// ---------- shared read helpers ----------

export const byId = <T extends { id: string }>(rows: T[], id: string | null | undefined): T | undefined => (id ? rows.find((r) => r.id === id) : undefined);

/** Price a group charges per month. */
export function groupPrice(d: DB, g: Group): number {
  return g.price_override ?? byId(d.courses, g.course_id)?.price ?? 0;
}

/** Enrolled in the group on a date (active, or ended after it). Without date: currently active. */
export function enrolledCount(d: DB, groupId: string, date?: string): number {
  let n = 0;
  for (const e of d.enrollments) {
    if (e.group_id !== groupId) continue;
    if (!date) { if (e.active) n++; }
    else if (e.start_date <= date && (e.active || (e.end_date !== null && e.end_date >= date))) n++;
  }
  return n;
}

/** Attendance rows per lesson id. */
export function attendanceByLesson(d: DB): Map<string, Attendance[]> {
  const m = new Map<string, Attendance[]>();
  for (const a of d.attendance) { const l = m.get(a.lesson_id); if (l) l.push(a); else m.set(a.lesson_id, [a]); }
  return m;
}

/** Comma-joined names of a student's active groups (null when none), like string_agg. */
export function studentGroupNames(d: DB, studentId: string): string | null {
  const names = d.enrollments.filter((e) => e.student_id === studentId && e.active).map((e) => byId(d.groups, e.group_id)?.name).filter(Boolean) as string[];
  return names.length ? names.join(", ") : null;
}

/** Instant -> Tashkent calendar date. */
export const tashkentDate = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 10);
/** Instant -> Tashkent "HH:MM". */
export const tashkentTime = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(11, 16);

/** Per-student debt as of a date: invoices due by then minus all ok payments; oldest unpaid due date (FIFO). */
export function studentDebt(d: DB, studentId: string, today: string): { debt: number; oldest: string | null; due: number; paid: number } {
  const inv = d.invoices.filter((i) => i.student_id === studentId && i.status === "ok" && i.due_date <= today).sort((a, b) => (a.due_date === b.due_date ? (a.id < b.id ? -1 : 1) : a.due_date < b.due_date ? -1 : 1));
  const paid = d.payments.reduce((s, p) => (p.student_id === studentId && p.status === "ok" ? s + p.amount : s), 0);
  let run = 0, oldest: string | null = null;
  for (const i of inv) { run += i.amount - i.discount; if (oldest === null && run > paid) oldest = i.due_date; }
  return { debt: run - paid, oldest, due: run, paid };
}

/** Materialises lessons for active groups in [from, to]. Idempotent per (group, origin_date). */
export function ensureLessonsIn(d: DB, from: string, to: string) {
  const have = new Set(d.lessons.map((l) => l.group_id + "|" + l.origin_date));
  for (let day = from; day <= to; day = addDay(day, 1)) {
    const dow = ((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
    for (const g of d.groups) {
      if (g.archived || day < g.start_date || !g.days.includes(dow)) continue;
      const k = g.id + "|" + day;
      if (have.has(k)) continue;
      have.add(k);
      d.lessons.push({ id: newId(d, "l"), group_id: g.id, teacher_id: g.teacher_id, room_id: g.room_id, origin_date: day, date: day, start_time: g.start_time, duration_min: g.duration_min, status: "scheduled", note: null, created_at: nowIso() });
    }
  }
}

export function addDay(date: string, n: number) {
  const t = new Date(date + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10);
}

/** Error with a Postgres-like code, so toResult() maps it to the same UI messages. */
export class StoreError extends Error {
  code: string;
  constructor(code: "23505" | "23503" | "23514" | "42501", message = code) { super(message); this.code = code; }
}
