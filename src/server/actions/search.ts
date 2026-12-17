import { asUser } from "@/lib/db";
import { getContext } from "@/server/context";
import { can } from "@/lib/permissions";

export type SearchHit = { type: "student" | "group" | "teacher" | "payment" | "lead"; id: string; title: string; sub: string; href: string };

/** Ctrl+K search. Every query runs as the user, so RLS trims results to what their role may see. */
export async function searchAll(raw: string): Promise<SearchHit[]> {
  const ctx = await getContext();
  const q = raw.trim().slice(0, 60);
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const receipt = /^#?\d{1,9}$/.test(q) ? Number(q.replace("#", "")) : null;
  return asUser(ctx.userId, async (db) => {
    const out: SearchHit[] = [];
    const students = await db<{ id: string; full_name: string; phone: string | null }>(
      `select id, full_name, phone from students where org_id = $1 and archived_at is null
         and (full_name ilike '%' || $2 || '%' or ($3 <> '' and replace(coalesce(phone, ''), '+', '') like '%' || $3 || '%'))
       order by full_name limit 6`,
      [ctx.org.id, q, digits.length >= 3 ? digits : ""],
    );
    out.push(...students.map((s) => ({ type: "student" as const, id: s.id, title: s.full_name, sub: s.phone ?? "", href: "/app/student?id=" + s.id })));
    const groups = await db<{ id: string; name: string; course: string }>(
      "select g.id, g.name, c.name as course from groups g join courses c on c.id = g.course_id where g.org_id = $1 and not g.archived and (g.name ilike '%' || $2 || '%' or c.name ilike '%' || $2 || '%') limit 5",
      [ctx.org.id, q],
    );
    out.push(...groups.map((g) => ({ type: "group" as const, id: g.id, title: g.name, sub: g.course, href: "/app/group?id=" + g.id })));
    const teachers = await db<{ id: string; full_name: string }>("select id, full_name from teachers where org_id = $1 and full_name ilike '%' || $2 || '%' limit 4", [ctx.org.id, q]);
    out.push(...teachers.map((t) => ({ type: "teacher" as const, id: t.id, title: t.full_name, sub: "", href: "/app/groups?view=teachers&teacher=" + t.id })));
    if (can(ctx.perms, "payments.read")) {
      const pays = await db<{ id: string; receipt_no: number; amount: number; full_name: string }>(
        `select p.id, p.receipt_no, p.amount, s.full_name from payments p join students s on s.id = p.student_id
          where p.org_id = $1 and ($2::bigint is not null and p.receipt_no = $2 or s.full_name ilike '%' || $3 || '%')
          order by p.paid_at desc limit 4`,
        [ctx.org.id, receipt, q],
      );
      out.push(...pays.map((p) => ({ type: "payment" as const, id: p.id, title: "#" + p.receipt_no + " · " + p.full_name, sub: String(p.amount), href: "/receipt?id=" + p.id })));
    }
    if (can(ctx.perms, "leads.write")) {
      const leads = await db<{ id: string; full_name: string; phone: string; stage: string }>(
        `select id, full_name, phone, stage from leads where org_id = $1 and stage <> 'won'
           and (full_name ilike '%' || $2 || '%' or ($3 <> '' and replace(phone, '+', '') like '%' || $3 || '%')) limit 4`,
        [ctx.org.id, q, digits.length >= 3 ? digits : ""],
      );
      out.push(...leads.map((l) => ({ type: "lead" as const, id: l.id, title: l.full_name, sub: l.phone, href: "/app/leads?focus=" + l.id })));
    }
    return out;
  });
}
