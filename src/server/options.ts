import { asUser } from "@/lib/db";
import { can } from "@/lib/permissions";
import type { Ctx } from "./context";

export type Options = {
  groups: { id: string; name: string; course: string; price: number; enrolled: number; capacity: number; teacherId: string | null }[];
  courses: { id: string; name: string; price: number }[];
  teachers: { id: string; name: string }[];
  rooms: { id: string; name: string; capacity: number }[];
};

/** Small lists the quick-add dialogs need (a center has tens of groups, not thousands). */
export async function loadOptions(ctx: Ctx): Promise<Options> {
  return asUser(ctx.userId, async (q) => {
    const groups = await q<Options["groups"][number]>(
      `select g.id, g.name, c.name as course, coalesce(g.price_override, c.price) as price, g.capacity, g.teacher_id as "teacherId",
              (select count(*)::int from enrollments e where e.group_id = g.id and e.active) as enrolled
         from groups g join courses c on c.id = g.course_id where g.org_id = $1 and not g.archived order by g.name`,
      [ctx.org.id],
    );
    const courses = await q<Options["courses"][number]>("select id, name, price from courses where org_id = $1 and active order by name", [ctx.org.id]);
    const teachers = can(ctx.perms, "groups.write") || can(ctx.perms, "team.write")
      ? await q<Options["teachers"][number]>("select id, full_name as name from teachers where org_id = $1 and active order by full_name", [ctx.org.id])
      : [];
    const rooms = await q<Options["rooms"][number]>("select id, name, capacity from rooms where org_id = $1 order by name", [ctx.org.id]);
    return { groups, courses, teachers, rooms };
  });
}
