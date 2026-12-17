import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import { asUser, type Q } from "@/lib/db";
import { getContext, need, type Ctx } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { attendanceMark, groupCreate, hhmm, isoDate, money, name, optionalUuid, uuid } from "@/lib/validation";
import { addDays, conflictsFor, fromMin, lessonDates, toMin, type Slot } from "@/lib/schedule";
import { ensureLessons, getSettings, rebuildFutureLessons } from "@/server/domain";
import { todayTashkent } from "@/lib/time";

export type Clash = { kind: "teacher" | "room"; group: string; date: string; start: string };
export type ScheduleCheck = { clashes: Clash[]; suggestions: { date?: string; start: string }[] };

async function busySlots(q: Q, orgId: string, from: string, to: string, excludeGroup?: string): Promise<Slot[]> {
  const rows = await q<{ id: string; teacher_id: string | null; room_id: string | null; date: string; start: string; duration_min: number; name: string }>(
    `select l.id, l.teacher_id, l.room_id, l.date, to_char(l.start_time, 'HH24:MI') as start, l.duration_min, g.name
       from lessons l join groups g on g.id = l.group_id
      where l.org_id = $1 and l.date between $2 and $3 and l.status = 'scheduled' and ($4::uuid is null or l.group_id <> $4)`,
    [orgId, from, to, excludeGroup ?? null],
  );
  return rows.map((r) => ({ id: r.id, label: r.name, teacherId: r.teacher_id, roomId: r.room_id, date: r.date, start: r.start, duration: r.duration_min }));
}

/** Checks a weekly pattern over the next two weeks and proposes start times that are free on every one of those days. */
async function checkPattern(q: Q, ctx: Ctx, p: { days: number[]; start: string; duration: number; teacherId: string | null; roomId: string | null; startDate: string }, excludeGroup?: string): Promise<ScheduleCheck> {
  const from = p.startDate > todayTashkent() ? p.startDate : todayTashkent();
  const to = addDays(from, 13);
  const busy = await busySlots(q, ctx.org.id, from, to, excludeGroup);
  const dates = lessonDates(p.days, from, to);
  const at = (start: string) => dates.flatMap((date) => conflictsFor({ teacherId: p.teacherId, roomId: p.roomId, date, start, duration: p.duration }, busy));
  const found = at(p.start);
  if (found.length === 0) return { clashes: [], suggestions: [] };
  const s = await getSettings(q, ctx.org.id);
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
    return asUser(ctx.userId, async (q) => {
      if (!force) {
        const check = await checkPattern(q, ctx, { days: g.days, start: g.startTime, duration: g.durationMin, teacherId: g.teacherId, roomId: g.roomId, startDate: g.startDate });
        if (check.clashes.length) return { check };
      }
      const [r] = await q<{ id: string }>(
        "insert into groups (org_id, course_id, teacher_id, room_id, name, days, start_time, duration_min, capacity, start_date) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id",
        [ctx.org.id, g.courseId, g.teacherId, g.roomId, g.name, g.days, g.startTime, g.durationMin, g.capacity, g.startDate],
      );
      await ensureLessons(q, ctx.org.id, todayTashkent(), addDays(todayTashkent(), 28));
      revalidatePath("/app", "layout");
      return { id: r.id };
    });
  });
}

export async function updateGroup(_: unknown, form: FormData): Promise<Result<{ check?: ScheduleCheck }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const id = uuid.parse(form.get("id"));
    const g = parseGroup(form);
    const force = form.get("force") === "1";
    return asUser(ctx.userId, async (q) => {
      if (!force) {
        const check = await checkPattern(q, ctx, { days: g.days, start: g.startTime, duration: g.durationMin, teacherId: g.teacherId, roomId: g.roomId, startDate: todayTashkent() }, id);
        if (check.clashes.length) return { check };
      }
      await q(
        "update groups set course_id=$3, teacher_id=$4, room_id=$5, name=$6, days=$7, start_time=$8, duration_min=$9, capacity=$10 where id=$1 and org_id=$2",
        [id, ctx.org.id, g.courseId, g.teacherId, g.roomId, g.name, g.days, g.startTime, g.durationMin, g.capacity],
      );
      await q(
        `update lessons set teacher_id = $2, room_id = $3, start_time = $4, duration_min = $5
          where group_id = $1 and date > $6 and date = origin_date and status = 'scheduled'`,
        [id, g.teacherId, g.roomId, g.startTime, g.durationMin, todayTashkent()],
      );
      await rebuildFutureLessons(q, ctx.org.id, id);
      revalidatePath("/app", "layout");
      return {};
    });
  });
}

export async function archiveGroup(groupId: string, undo = false): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const id = uuid.parse(groupId);
    await asUser(ctx.userId, async (q) => {
      await q("update groups set archived = $3 where id = $1 and org_id = $2", [id, ctx.org.id, !undo]);
      if (!undo) await q("update lessons set status = 'cancelled', note = 'Guruh yopildi' where group_id = $1 and date > $2 and status = 'scheduled'", [id, todayTashkent()]);
      else await q("update lessons set status = 'scheduled', note = null where group_id = $1 and date > $2 and note = 'Guruh yopildi'", [id, todayTashkent()]);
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
    const d = z
      .object({ id: uuid, date: isoDate, start: hhmm, roomId: optionalUuid, force: z.boolean() })
      .parse({ id: form.get("id"), date: form.get("date"), start: form.get("start"), roomId: form.get("roomId") || null, force: form.get("force") === "1" });
    return asUser(ctx.userId, async (q) => {
      const [l] = await q<{ teacher_id: string | null; room_id: string | null; duration_min: number }>("select teacher_id, room_id, duration_min from lessons where id = $1 and org_id = $2", [d.id, ctx.org.id]);
      if (!l) throw new Error("not_found");
      const roomId = d.roomId ?? l.room_id;
      if (!d.force) {
        const busy = await busySlots(q, ctx.org.id, d.date, d.date);
        const cand: Slot = { id: d.id, teacherId: l.teacher_id, roomId, date: d.date, start: d.start, duration: l.duration_min };
        const clashes = conflictsFor(cand, busy);
        if (clashes.length) {
          const s = await getSettings(q, ctx.org.id);
          const { suggestSlots } = await import("@/lib/schedule");
          const wider = await busySlots(q, ctx.org.id, d.date, addDays(d.date, 6));
          return {
            check: {
              clashes: clashes.map((c) => ({ kind: c.kind, group: c.with.label ?? "", date: c.with.date, start: c.with.start })),
              suggestions: suggestSlots(cand, wider, { workStart: s.work_start, workEnd: s.work_end, limit: 4 }),
            },
          };
        }
      }
      await q("update lessons set date = $3, start_time = $4, room_id = $5 where id = $1 and org_id = $2", [d.id, ctx.org.id, d.date, d.start, roomId]);
      revalidatePath("/app", "layout");
      return {};
    });
  });
}

export async function setLessonStatus(lessonId: string, status: "scheduled" | "cancelled", note?: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "schedule.write");
    const d = z.object({ id: uuid, status: z.enum(["scheduled", "cancelled"]), note: z.string().trim().max(200).optional() }).parse({ id: lessonId, status, note });
    const rows = await asUser(ctx.userId, (q) => q("update lessons set status = $3, note = $4 where id = $1 and org_id = $2 returning id", [d.id, ctx.org.id, d.status, d.note ?? null]));
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export type MarkResult = { saved: number; drafted: number; previous: { studentId: string; status: string | null; grade: number | null; comment: string | null }[] };

/** Saves a whole lesson's attendance in one go. Returns the previous marks so the UI can offer Undo. */
export async function markAttendance(input: z.input<typeof attendanceMark>): Promise<Result<MarkResult>> {
  return guard(async () => {
    const ctx = await getContext();
    const d = attendanceMark.parse(input);
    const out = await asUser(ctx.userId, async (q) => {
      const [lesson] = await q<{ id: string; group_id: string; date: string; name: string }>(
        "select l.id, l.group_id, l.date, g.name from lessons l join groups g on g.id = l.group_id where l.id = $1 and l.org_id = $2",
        [d.lessonId, ctx.org.id],
      );
      if (!lesson) throw new Error("not_found");
      const [{ allowed }] = await q<{ allowed: boolean }>("select app.can_mark_group($1, $2) as allowed", [ctx.org.id, lesson.group_id]);
      if (!allowed) throw new Error("forbidden");
      const ids = d.marks.map((m) => m.studentId);
      const prevRows = await q<{ student_id: string; status: string; grade: number | null; comment: string | null }>(
        "select student_id, status, grade, comment from attendance where lesson_id = $1 and student_id = any($2)",
        [d.lessonId, ids],
      );
      const previous = ids.map((id) => {
        const p = prevRows.find((r) => r.student_id === id);
        return { studentId: id, status: p?.status ?? null, grade: p?.grade ?? null, comment: p?.comment ?? null };
      });
      // Only students enrolled in this group can be marked.
      const valid = new Set((await q<{ student_id: string }>("select student_id from enrollments where group_id = $1 and student_id = any($2)", [lesson.group_id, ids])).map((r) => r.student_id));
      let saved = 0;
      for (const m of d.marks) {
        if (!valid.has(m.studentId)) continue;
        await q(
          `insert into attendance (org_id, lesson_id, student_id, status, grade, comment, marked_by)
           values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (lesson_id, student_id) do update set status = excluded.status, grade = excluded.grade, comment = excluded.comment,
             marked_by = excluded.marked_by, marked_at = now()
           where (attendance.status, attendance.grade, attendance.comment) is distinct from (excluded.status, excluded.grade, excluded.comment)`,
          [ctx.org.id, d.lessonId, m.studentId, m.status, m.grade ?? null, m.comment ?? null, ctx.userId],
        );
        saved++;
      }
      // Ziyo Flow: absence notice drafts for parents (sent only after someone confirms).
      let drafted = 0;
      const s = await getSettings(q, ctx.org.id);
      const absent = d.marks.filter((m) => m.status === "absent" && valid.has(m.studentId) && previous.find((p) => p.studentId === m.studentId)?.status !== "absent");
      if (s.flows.absence_notice && absent.length) {
        const canDraft = await q<{ ok: boolean }>("select app.has_perm($1, 'students.write') as ok", [ctx.org.id]);
        if (canDraft[0]?.ok) {
          const kids = await q<{ id: string; full_name: string; parent_id: string | null }>("select id, full_name, parent_id from students where id = any($1)", [absent.map((a) => a.studentId)]);
          for (const k of kids) {
            if (!k.parent_id) continue;
            await q("insert into notifications (org_id, kind, parent_id, student_id, body, created_by) values ($1, 'absence', $2, $3, $4, $5)", [
              ctx.org.id, k.parent_id, k.id,
              "Assalomu alaykum! " + k.full_name + " bugun (" + lesson.date + ") «" + lesson.name + "» darsiga kelmadi. Sababini bilsangiz, iltimos, markazga xabar bering.",
              ctx.userId,
            ]);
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
    const d = z.object({ name, price: money }).parse({ name: form.get("name"), price: form.get("price") });
    const [r] = await asUser(ctx.userId, (q) => q<{ id: string }>("insert into courses (org_id, name, price) values ($1,$2,$3) returning id", [ctx.org.id, d.name, d.price]));
    revalidatePath("/app", "layout");
    return r;
  });
}

export async function createRoom(_: unknown, form: FormData): Promise<Result<{ id: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const d = z.object({ name: z.string().trim().min(1, "name").max(60), capacity: z.coerce.number().int().min(1).max(500) }).parse({ name: form.get("name"), capacity: form.get("capacity") || 12 });
    const [r] = await asUser(ctx.userId, (q) => q<{ id: string }>("insert into rooms (org_id, name, capacity) values ($1,$2,$3) returning id", [ctx.org.id, d.name, d.capacity]));
    revalidatePath("/app", "layout");
    return r;
  });
}

/** Makes sure lessons exist for a visible range (called by schedule views; cheap and idempotent). */
export async function ensureRange(from: string, to: string) {
  const ctx = await getContext();
  const d = z.object({ from: isoDate, to: isoDate }).parse({ from, to });
  if (d.to < d.from || addDays(d.from, 62) < d.to) throw new Error("bad_range");
  await asUser(ctx.userId, (q) => ensureLessons(q, ctx.org.id, d.from, d.to));
}

/** Undo for attendance: puts back the marks a lesson had before this editing session (removing ones that did not exist). */
export async function restoreAttendance(lessonId: string, previous: { studentId: string; status: string | null; grade: number | null; comment: string | null }[]): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const id = uuid.parse(lessonId);
    const prev = z.array(z.object({ studentId: uuid, status: z.enum(["present", "absent", "late", "excused"]).nullable(), grade: z.number().int().min(1).max(5).nullable(), comment: z.string().max(500).nullable() })).max(200).parse(previous);
    await asUser(ctx.userId, async (q) => {
      const [l] = await q<{ group_id: string }>("select group_id from lessons where id = $1 and org_id = $2", [id, ctx.org.id]);
      if (!l) throw new Error("not_found");
      const [{ allowed }] = await q<{ allowed: boolean }>("select app.can_mark_group($1, $2) as allowed", [ctx.org.id, l.group_id]);
      if (!allowed) throw new Error("forbidden");
      const gone = prev.filter((p) => p.status === null).map((p) => p.studentId);
      if (gone.length) await q("delete from attendance where lesson_id = $1 and student_id = any($2)", [id, gone]);
      for (const p of prev.filter((x) => x.status !== null)) {
        await q("update attendance set status = $3, grade = $4, comment = $5, marked_by = $6, marked_at = now() where lesson_id = $1 and student_id = $2", [id, p.studentId, p.status, p.grade, p.comment, ctx.userId]);
      }
    });
    revalidatePath("/app", "layout");
    return null;
  });
}
