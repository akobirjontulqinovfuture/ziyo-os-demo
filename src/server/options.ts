import { can } from "@/lib/permissions";
import { db, enrolledCount, groupPrice, byId } from "@/lib/store";
import type { Ctx } from "./context";

export type Options = {
  groups: { id: string; name: string; course: string; price: number; enrolled: number; capacity: number; teacherId: string | null }[];
  courses: { id: string; name: string; price: number }[];
  teachers: { id: string; name: string }[];
  rooms: { id: string; name: string; capacity: number }[];
};

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

/** Small lists the quick-add dialogs need. */
export async function loadOptions(ctx: Ctx): Promise<Options> {
  const d = db();
  const groups = d.groups.filter((g) => !g.archived).map((g) => ({ id: g.id, name: g.name, course: byId(d.courses, g.course_id)?.name ?? "", price: groupPrice(d, g), capacity: g.capacity, teacherId: g.teacher_id, enrolled: enrolledCount(d, g.id) })).sort(byName);
  const courses = d.courses.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, price: c.price })).sort(byName);
  const teachers = can(ctx.perms, "groups.write") || can(ctx.perms, "team.write") ? d.teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.full_name })).sort(byName) : [];
  const rooms = d.rooms.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity })).sort(byName);
  return { groups, courses, teachers, rooms };
}
