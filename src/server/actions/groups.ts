import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { db, mutate, saveQuiet, newId, nowIso, audit, byId, ensureLessonsIn, type DB, type Attendance } from "@/lib/store";
import { getContext, need, type Ctx } from "@/server/context";
import { can } from "@/lib/permissions";
import { guard, type Result } from "@/server/result";
import { attendanceMark, groupCreate, hhmm, isoDate, money, name, optionalUuid, uuid } from "@/lib/validation";
import { addDays, conflictsFor, fromMin, lessonDates, toMin, type Slot } from "@/lib/schedule";
import { ensureLessons, getSettings, rebuildFutureLessons } from "@/server/domain";
import { todayTashkent } from "@/lib/time";

export type Clash = { kind: "teacher" | "room"; group: string; date: string; start: string };
export type ScheduleCheck = { clashes: Clash[]; suggestions: { date?: string; start: string }[] };

/** app.can_mark_group(): attendance.write, or attendance.own on a group the current user teaches. */
function canMarkGroup(d: DB, ctx: Ctx, groupId: string): boolean {
  if (can(ctx.perms, "attendance.write")) return true;
  return can(ctx.perms, "attendance.own") && byId(d.groups, groupId)?.teacher_id === (ctx.teacherId ?? "__none__");
}

function busySlots(d: DB, from: string, to: string, excludeGroup?: string): Slot[] {
  const out: Slot[] = [];
  for (const l of d.lessons) {
    if (l.date < from || l.date > to || l.status !== "scheduled" || (excludeGroup && l.group_id === excludeGroup)) continue;
    const g = byId(d.groups, l.group_id);
    if (!g) continue;
    out.push({ id: l.id, label: g.name, teacherId: l.teacher_id, roomId: l.room_id, date: l.date, start: l.start_time, duration: l.duration_min });
  }
  return out;
}

/** Checks a weekly pattern over the next two weeks and proposes start times that are free on every one of those days. */
function checkPattern(d: DB, p: { days: number[]; start: string; duration: number; teacherId: string | null; roomId: string | null; startDate: string }, excludeGroup?: string): ScheduleCheck {
  const from = p.startDate > todayTashkent() ? p.startDate : todayTashkent();
  const to = addDays(from, 13);
  const busy = busySlots(d, from, to, excludeGroup);
  const dates = lessonDates(p.days, from, to);
  const at = (start: string) => dates.flatMap((date) => conflictsFor({ teacherId: p.teacherId, roomId: p.roomId, date, start, duration: p.duration }, busy));
  const found = at(p.start);
  if (found.length === 0) return { clashes: [], suggestions: [] };
  const s = getSettings(d);
  const ws = toMin(s.work_start), we = toMin(s.work_end), want = toMin(p.start);
  const starts: number[] = [];
  for (let m = ws; m + p.duration <= we; m += 30) starts.push(m);
  starts.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
  const suggestions = starts.filter((m) => m !== want && at(fromMin(m)).length === 0).slice(0, 4).map((m) => ({ start: fromMin(m) }));
  const seen = new Set<string>();
  const clashes = found
    .map((c) => ({ kind: c.kind, group: c.with.label ?? "", date: c.with.date, start: c.with.start }))
    .filter((c) => (seen.has(c.kind + c.group) ? false : (seen.add(c.kind + c.group), true)));
  return { clashes, suggestions };
}

function parseGroup(form: FormData) {
  return groupCreate.parse({
    name: form.get("name"),
    courseId: form.get("courseId"),
    teacherId: form.get("teacherId") || null,
    roomId: form.get("roomId") || null,
    days: form.getAll("days"),
    startTime: form.get("startTime"),
    durationMin: form.get("durationMin") || 90,
    capacity: form.get("capacity") || 12,
    startDate: form.get("startDate") || todayTashkent(),
  });
}

export async function createGroup(_: unknown, form: FormData): Promise<Result<{ id?: string; check?: ScheduleCheck }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const g = parseGroup(form);
    const force = form.get("force") === "1";
    const out = mutate((d) => {
      if (!force) {
        const check = checkPattern(d, { days: g.days, start: g.startTime, duration: g.durationMin, teacherId: g.teacherId, roomId: g.roomId, startDate: g.startDate });
        if (check.clashes.length) return { check };
      }
      const id = newId(d, "g");
      d.groups.push({ id, course_id: g.courseId, teacher_id: g.teacherId, room_id: g.roomId, name: g.name, capacity: g.capacity, days: [...g.days], start_time: g.startTime, duration_min: g.durationMin, start_date: g.startDate, price_override: null, archived: false, created_at: nowIso() });
      ensureLessons(d, todayTashkent(), addDays(todayTashkent(), 28));
      return { id };
    });
    if ("id" in out) revalidatePath("/app", "layout");
    return out;
  });
}

export async function updateGroup(_: unknown, form: FormData): Promise<Result<{ check?: ScheduleCheck }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const id = uuid.parse(form.get("id"));
    const g = parseGroup(form);
    const force = form.get("force") === "1";
    const out = mutate((d): { check?: ScheduleCheck } => {
      if (!force) {
        const check = checkPattern(d, { days: g.days, start: g.startTime, duration: g.durationMin, teacherId: g.teacherId, roomId: g.roomId, startDate: todayTashkent() }, id);
        if (check.clashes.length) return { check };
      }
      const today = todayTashkent();
      const row = byId(d.groups, id);
      if (row) {
        row.course_id = g.courseId; row.teacher_id = g.teacherId; row.room_id = g.roomId; row.name = g.name; row.days = [...g.days];
        row.start_time = g.startTime; row.duration_min = g.durationMin; row.capacity = g.capacity;
      }
      for (const l of d.lessons) {
        if (l.group_id === id && l.date > today && l.date === l.origin_date && l.status === "scheduled") {
          l.teacher_id = g.teacherId; l.room_id = g.roomId; l.start_time = g.startTime; l.duration_min = g.durationMin;
        }
      }
      rebuildFutureLessons(d, id);
      return {};
    });
    if (!out.check) revalidatePath("/app", "layout");
    return out;
  });
}

export async function archiveGroup(groupId: string, undo = false): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const id = uuid.parse(groupId);
    mutate((d) => {
      const today = todayTashkent();
      const row = byId(d.groups, id);
      if (row) row.archived = !undo;
      for (const l of d.lessons) {
        if (l.group_id !== id || !(l.date > today)) continue;
        if (!undo) { if (l.status === "scheduled") { l.status = "cancelled"; l.note = "Guruh yopildi"; } }
        else if (l.note === "Guruh yopildi") { l.status = "scheduled"; l.note = null; }
      }
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

/** Moves one lesson. Warns about teacher/room clashes and proposes the nearest free times. */
export async function moveLesson(_: unknown, form: FormData): Promise<Result<{ check?: ScheduleCheck }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "schedule.write");
    const p = z
      .object({ id: uuid, date: isoDate, start: hhmm, roomId: optionalUuid, force: z.boolean() })
      .parse({ id: form.get("id"), date: form.get("date"), start: form.get("start"), roomId: form.get("roomId") || null, force: form.get("force") === "1" });
    const check = await (async () => {
      const d = db();
      const l = byId(d.lessons, p.id);
      if (!l) throw new Error("not_found");
      const roomId = p.roomId ?? l.room_id;
      if (p.force) return null;
      const busy = busySlots(d, p.date, p.date);
      const cand: Slot = { id: p.id, teacherId: l.teacher_id, roomId, date: p.date, start: p.start, duration: l.duration_min };
      const clashes = conflictsFor(cand, busy);
      if (!clashes.length) return null;
      const s = getSettings(d);
      const { suggestSlots } = await import("@/lib/schedule");
      const wider = busySlots(d, p.date, addDays(p.date, 6));
      return {
        clashes: clashes.map((c) => ({ kind: c.kind, group: c.with.label ?? "", date: c.with.date, start: c.with.start })),
        suggestions: suggestSlots(cand, wider, { workStart: s.work_start, workEnd: s.work_end, limit: 4 }),
      } satisfies ScheduleCheck;
    })();
    if (check) return { check };
    mutate((d) => {
      const l = byId(d.lessons, p.id);
      if (!l) throw new Error("not_found");
      l.date = p.date; l.start_time = p.start; l.room_id = p.roomId ?? l.room_id;
    });
    revalidatePath("/app", "layout");
    return {};
  });
}

export async function setLessonStatus(lessonId: string, status: "scheduled" | "cancelled", note?: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "schedule.write");
    const p = z.object({ id: uuid, status: z.enum(["scheduled", "cancelled"]), note: z.string().trim().max(200).optional() }).parse({ id: lessonId, status, note });
    const found = mutate((d) => {
      const l = byId(d.lessons, p.id);
      if (!l) return false;
      l.status = p.status; l.note = p.note ?? null;
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export type MarkResult = { saved: number; drafted: number; previous: { studentId: string; status: string | null; grade: number | null; comment: string | null }[] };

const snap = (a: Attendance) => ({ ...a });

/** Saves a whole lesson's attendance in one go. Returns the previous marks so the UI can offer Undo. */
export async function markAttendance(input: z.input<typeof attendanceMark>): Promise<Result<MarkResult>> {
  return guard(async () => {
    const ctx = await getContext();
    const p = attendanceMark.parse(input);
    const out = mutate((d): MarkResult => {
      const l = byId(d.lessons, p.lessonId);
      const g = l ? byId(d.groups, l.group_id) : undefined;
      if (!l || !g) throw new Error("not_found");
      const lesson = { id: l.id, group_id: l.group_id, date: l.date, name: g.name };
      if (!canMarkGroup(d, ctx, lesson.group_id)) throw new Error("forbidden");
      const ids = p.marks.map((m) => m.studentId);
      const byStudent = new Map(d.attendance.filter((a) => a.lesson_id === p.lessonId).map((a) => [a.student_id, a]));
      const previous = ids.map((id) => {
        const r = byStudent.get(id);
        return { studentId: id, status: r?.status ?? null, grade: r?.grade ?? null, comment: r?.comment ?? null };
      });
      // Only students enrolled in this group can be marked.
      const valid = new Set(d.enrollments.filter((e) => e.group_id === lesson.group_id && ids.includes(e.student_id)).map((e) => e.student_id));
      let saved = 0;
      for (const m of p.marks) {
        if (!valid.has(m.studentId)) continue;
        const grade = m.grade ?? null, comment = m.comment ?? null;
        const cur = byStudent.get(m.studentId);
        if (!cur) {
          const row: Attendance = { id: newId(d, "a"), lesson_id: p.lessonId, student_id: m.studentId, status: m.status, grade, comment, marked_by: ctx.userId, marked_at: nowIso() };
          d.attendance.push(row);
          byStudent.set(m.studentId, row);
          audit(d, "attendance", "insert", row.id, row.student_id, null, snap(row));
        } else if (cur.status !== m.status || cur.grade !== grade || cur.comment !== comment) {
          const before = snap(cur);
          cur.status = m.status; cur.grade = grade; cur.comment = comment; cur.marked_by = ctx.userId; cur.marked_at = nowIso();
          audit(d, "attendance", "update", cur.id, cur.student_id, before, snap(cur));
        }
        saved++;
      }
      // Ziyo Flow: absence notice drafts for parents (sent only after someone confirms).
      let drafted = 0;
      const s = getSettings(d);
      const absent = p.marks.filter((m) => m.status === "absent" && valid.has(m.studentId) && previous.find((x) => x.studentId === m.studentId)?.status !== "absent");
      if (s.flows.absence_notice && absent.length) {
        if (can(ctx.perms, "students.write")) {
          const want = new Set(absent.map((a) => a.studentId));
          for (const k of d.students.filter((x) => want.has(x.id))) {
            if (!k.parent_id) continue;
            d.notifications.push({
              id: newId(d, "n"), kind: "absence", channel: "telegram", parent_id: k.parent_id, student_id: k.id,
              body: "Assalomu alaykum! " + k.full_name + " bugun (" + lesson.date + ") «" + lesson.name + "» darsiga kelmadi. Sababini bilsangiz, iltimos, markazga xabar bering.",
              status: "draft", error: null, created_by: ctx.userId, created_at: nowIso(), sent_at: null,
            });
            drafted++;
          }
        }
      }
      return { saved, drafted, previous };
    });
    revalidatePath("/app", "layout");
    return out;
  });
}

export async function createCourse(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const p = z.object({ name, price: money }).parse({ name: form.get("name"), price: form.get("price") });
    const r = mutate((d) => {
      const id = newId(d, "c");
      d.courses.push({ id, name: p.name, price: p.price, duration_months: null, active: true, created_at: nowIso() });
      return { id };
    });
    revalidatePath("/app", "layout");
    return r;
  });
}

export async function createRoom(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const p = z.object({ name: z.string().trim().min(1, "name").max(60), capacity: z.coerce.number().int().min(1).max(500) }).parse({ name: form.get("name"), capacity: form.get("capacity") || 12 });
    const r = mutate((d) => {
      const id = newId(d, "r");
      d.rooms.push({ id, name: p.name, capacity: p.capacity, created_at: nowIso() });
      return { id };
    });
    revalidatePath("/app", "layout");
    return r;
  });
}

/** Makes sure lessons exist for a visible range (called by schedule views; cheap and idempotent). */
export async function ensureRange(from: string, to: string) {
  await getContext();
  const p = z.object({ from: isoDate, to: isoDate }).parse({ from, to });
  if (p.to < p.from || addDays(p.from, 62) < p.to) throw new Error("bad_range");
  const d = db();
  const before = d.lessons.length;
  ensureLessonsIn(d, p.from, p.to);
  if (d.lessons.length !== before) saveQuiet();
}

/** Undo for attendance: puts back the marks a lesson had before this editing session (removing ones that did not exist). */
export async function restoreAttendance(lessonId: string, previous: { studentId: string; status: string | null; grade: number | null; comment: string | null }[]): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const id = uuid.parse(lessonId);
    const prev = z.array(z.object({ studentId: uuid, status: z.enum(["present", "absent", "late", "excused"]).nullable(), grade: z.number().int().min(1).max(5).nullable(), comment: z.string().max(500).nullable() })).max(200).parse(previous);
    mutate((d) => {
      const l = byId(d.lessons, id);
      if (!l) throw new Error("not_found");
      if (!canMarkGroup(d, ctx, l.group_id)) throw new Error("forbidden");
      const gone = new Set(prev.filter((p) => p.status === null).map((p) => p.studentId));
      if (gone.size) {
        const removed = d.attendance.filter((a) => a.lesson_id === id && gone.has(a.student_id));
        d.attendance = d.attendance.filter((a) => !(a.lesson_id === id && gone.has(a.student_id)));
        for (const a of removed) audit(d, "attendance", "delete", a.id, a.student_id, snap(a), null);
      }
      for (const p of prev) {
        if (p.status === null) continue;
        const a = d.attendance.find((x) => x.lesson_id === id && x.student_id === p.studentId);
        if (!a) continue;
        const before = snap(a);
        a.status = p.status; a.grade = p.grade; a.comment = p.comment; a.marked_by = ctx.userId; a.marked_at = nowIso();
        audit(d, "attendance", "update", a.id, a.student_id, before, snap(a));
      }
    });
    revalidatePath("/app", "layout");
    return null;
  });
}
