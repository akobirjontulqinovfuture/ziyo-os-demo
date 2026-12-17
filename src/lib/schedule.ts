// Schedule logic: lesson dates, clash detection and free-slot suggestions. Pure and unit-tested.

export type Slot = {
  id?: string;
  label?: string;
  teacherId: string | null;
  roomId: string | null;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  duration: number; // minutes
};

export type Conflict = { kind: "teacher" | "room"; with: Slot };

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fromMin = (m: number) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

/** ISO weekday 1=Mon..7=Sun for a YYYY-MM-DD date. */
export function isoWeekday(date: string): number {
  const d = new Date(date + "T00:00:00Z").getUTCDay();
  return d === 0 ? 7 : d;
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing date. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** Dates in [from, to] that fall on the group's weekdays, never before the group's start date. */
export function lessonDates(days: number[], from: string, to: string, startDate?: string): string[] {
  const set = new Set(days);
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (startDate && d < startDate) continue;
    if (set.has(isoWeekday(d))) out.push(d);
  }
  return out;
}

export function overlaps(a: Slot, b: Slot): boolean {
  if (a.date !== b.date) return false;
  const a0 = toMin(a.start), a1 = a0 + a.duration;
  const b0 = toMin(b.start), b1 = b0 + b.duration;
  return a0 < b1 && b0 < a1;
}

/** Clashes of one candidate slot against existing ones (same id is ignored, so moving a lesson does not clash with itself). */
export function conflictsFor(candidate: Slot, existing: Slot[]): Conflict[] {
  const out: Conflict[] = [];
  for (const s of existing) {
    if (candidate.id && s.id === candidate.id) continue;
    if (!overlaps(candidate, s)) continue;
    if (candidate.teacherId && s.teacherId === candidate.teacherId) out.push({ kind: "teacher", with: s });
    if (candidate.roomId && s.roomId === candidate.roomId) out.push({ kind: "room", with: s });
  }
  return out;
}

/** All clashing pairs within a set of slots (each pair once). */
export function detectConflicts(slots: Slot[]): { a: Slot; b: Slot; kind: "teacher" | "room" }[] {
  const out: { a: Slot; b: Slot; kind: "teacher" | "room" }[] = [];
  const byDate = new Map<string, Slot[]>();
  for (const s of slots) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  for (const list of byDate.values()) {
    const sorted = list.slice().sort((x, y) => toMin(x.start) - toMin(y.start));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i], b = sorted[j];
        if (toMin(b.start) >= toMin(a.start) + a.duration) break;
        if (a.teacherId && a.teacherId === b.teacherId) out.push({ a, b, kind: "teacher" });
        if (a.roomId && a.roomId === b.roomId) out.push({ a, b, kind: "room" });
      }
    }
  }
  return out;
}

export type Suggestion = { date: string; start: string };

/**
 * Free starts for the candidate's teacher and room inside working hours.
 * Scans the candidate's date first, then the following days, nearest time first.
 */
export function suggestSlots(
  candidate: Slot,
  existing: Slot[],
  opts: { workStart?: string; workEnd?: string; step?: number; limit?: number; days?: number; allowedWeekdays?: number[] } = {},
): Suggestion[] {
  const ws = toMin(opts.workStart ?? "08:00");
  const we = toMin(opts.workEnd ?? "21:00");
  const step = opts.step ?? 30;
  const limit = opts.limit ?? 4;
  const scanDays = opts.days ?? 7;
  const want = toMin(candidate.start);
  const out: Suggestion[] = [];
  for (let k = 0; k < scanDays && out.length < limit; k++) {
    const date = addDays(candidate.date, k);
    if (opts.allowedWeekdays && !opts.allowedWeekdays.includes(isoWeekday(date))) continue;
    const starts: number[] = [];
    for (let m = ws; m + candidate.duration <= we; m += step) starts.push(m);
    starts.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b);
    for (const m of starts) {
      const probe = { ...candidate, date, start: fromMin(m) };
      if (k === 0 && m === want) continue;
      if (conflictsFor(probe, existing).length === 0) {
        out.push({ date, start: probe.start });
        if (out.length >= limit) break;
      }
    }
  }
  return out;
}
