import { detectConflicts } from "@/lib/schedule";
import { attendanceByLesson, byId, enrolledCount, type DB } from "@/lib/store";

export type LessonRow = {
  id: string; group_id: string; group: string; course: string; date: string; start: string; duration: number; status: string;
  teacher_id: string | null; teacher: string | null; room_id: string | null; room: string | null; moved: boolean; note: string | null;
  marked: number; enrolled: number; clash?: boolean;
};

export function lessonsBetween(d: DB, from: string, to: string, teacherId?: string | null): LessonRow[] {
  const marks = attendanceByLesson(d);
  const rows: LessonRow[] = [];
  for (const l of d.lessons) {
    if (l.date < from || l.date > to || (teacherId && l.teacher_id !== teacherId)) continue;
    const g = byId(d.groups, l.group_id);
    if (!g || g.archived) continue;
    rows.push({
      id: l.id, group_id: l.group_id, group: g.name, course: byId(d.courses, g.course_id)?.name ?? "", date: l.date, start: l.start_time, duration: l.duration_min, status: l.status,
      teacher_id: l.teacher_id, teacher: byId(d.teachers, l.teacher_id)?.full_name ?? null, room_id: l.room_id, room: byId(d.rooms, l.room_id)?.name ?? null,
      moved: l.date !== l.origin_date || l.start_time !== g.start_time, note: l.note, marked: marks.get(l.id)?.length ?? 0, enrolled: enrolledCount(d, l.group_id, l.date),
    });
  }
  rows.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.start !== b.start ? (a.start < b.start ? -1 : 1) : a.group.localeCompare(b.group)));
  const live = rows.filter((r) => r.status === "scheduled");
  const clashIds = new Set(
    detectConflicts(live.map((r) => ({ id: r.id, teacherId: r.teacher_id, roomId: r.room_id, date: r.date, start: r.start, duration: r.duration }))).flatMap((c) => [c.a.id!, c.b.id!]),
  );
  return rows.map((r) => ({ ...r, clash: clashIds.has(r.id) }));
}
