import type { Q } from "@/lib/db";
import { detectConflicts } from "@/lib/schedule";

export type LessonRow = {
  id: string; group_id: string; group: string; course: string; date: string; start: string; duration: number; status: string;
  teacher_id: string | null; teacher: string | null; room_id: string | null; room: string | null; moved: boolean; note: string | null;
  marked: number; enrolled: number; clash?: boolean;
};

export async function lessonsBetween(q: Q, orgId: string, from: string, to: string, teacherId?: string | null): Promise<LessonRow[]> {
  const rows = await q<LessonRow>(
    `select l.id, l.group_id, g.name as group, c.name as course, l.date, to_char(l.start_time, 'HH24:MI') as start, l.duration_min as duration, l.status,
            l.teacher_id, t.full_name as teacher, l.room_id, r.name as room, (l.date <> l.origin_date or l.start_time <> g.start_time) as moved, l.note,
            (select count(*)::int from attendance a where a.lesson_id = l.id) as marked,
            (select count(*)::int from enrollments e where e.group_id = l.group_id and e.start_date <= l.date and (e.active or e.end_date >= l.date)) as enrolled
       from lessons l join groups g on g.id = l.group_id join courses c on c.id = g.course_id
       left join teachers t on t.id = l.teacher_id left join rooms r on r.id = l.room_id
      where l.org_id = $1 and l.date between $2 and $3 and not g.archived and ($4::uuid is null or l.teacher_id = $4)
      order by l.date, l.start_time, g.name`,
    [orgId, from, to, teacherId ?? null],
  );
  const live = rows.filter((r) => r.status === "scheduled");
  const clashIds = new Set(
    detectConflicts(live.map((r) => ({ id: r.id, teacherId: r.teacher_id, roomId: r.room_id, date: r.date, start: r.start, duration: r.duration }))).flatMap((c) => [c.a.id!, c.b.id!]),
  );
  return rows.map((r) => ({ ...r, clash: clashIds.has(r.id) }));
}
