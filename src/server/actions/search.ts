import { db, byId } from "@/lib/store";
import { getContext } from "@/server/context";
import { can } from "@/lib/permissions";

export type SearchHit = { type: "student" | "group" | "teacher" | "payment" | "lead"; id: string; title: string; sub: string; href: string };

/** Ctrl+K search. Results are trimmed to what the current role may see (as the old row-level security did). */
export async function searchAll(raw: string): Promise<SearchHit[]> {
  const ctx = await getContext();
  const q = raw.trim().slice(0, 60);
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const receipt = /^#?\d{1,9}$/.test(q) ? Number(q.replace("#", "")) : null;
  const d = db();
  const needle = q.toLowerCase();
  const has = (v: string | null | undefined) => (v ?? "").toLowerCase().includes(needle);
  const phoneDigits = digits.length >= 3 ? digits : "";
  const phoneHas = (p: string | null | undefined) => phoneDigits !== "" && (p ?? "").replace(/\+/g, "").includes(phoneDigits);
  const out: SearchHit[] = [];

  // students_select: students.read, or the teacher of one of the student's active groups.
  const seesAll = can(ctx.perms, "students.read");
  const taught = new Set(ctx.teacherId ? d.groups.filter((g) => g.teacher_id === ctx.teacherId).map((g) => g.id) : []);
  const visibleStudent = (id: string) => seesAll || d.enrollments.some((e) => e.student_id === id && e.active && taught.has(e.group_id));
  const students = d.students
    .filter((s) => s.archived_at === null && visibleStudent(s.id) && (has(s.full_name) || phoneHas(s.phone)))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .slice(0, 6);
  out.push(...students.map((s) => ({ type: "student" as const, id: s.id, title: s.full_name, sub: s.phone ?? "", href: "/app/student?id=" + s.id })));

  const groups = d.groups
    .filter((g) => !g.archived && byId(d.courses, g.course_id) && (has(g.name) || has(byId(d.courses, g.course_id)!.name)))
    .slice(0, 5);
  out.push(...groups.map((g) => ({ type: "group" as const, id: g.id, title: g.name, sub: byId(d.courses, g.course_id)?.name ?? "", href: "/app/group?id=" + g.id })));

  const teachers = d.teachers.filter((t) => has(t.full_name)).slice(0, 4);
  out.push(...teachers.map((t) => ({ type: "teacher" as const, id: t.id, title: t.full_name, sub: "", href: "/app/groups?view=teachers&teacher=" + t.id })));

  if (can(ctx.perms, "payments.read")) {
    const pays = d.payments
      .filter((p) => { const s = byId(d.students, p.student_id); return !!s && ((receipt !== null && p.receipt_no === receipt) || has(s.full_name)); })
      .sort((a, b) => (a.paid_at < b.paid_at ? 1 : a.paid_at > b.paid_at ? -1 : 0))
      .slice(0, 4);
    out.push(...pays.map((p) => ({ type: "payment" as const, id: p.id, title: "#" + p.receipt_no + " · " + (byId(d.students, p.student_id)?.full_name ?? ""), sub: String(p.amount), href: "/receipt?id=" + p.id })));
  }
  if (can(ctx.perms, "leads.write")) {
    const leads = d.leads.filter((l) => l.stage !== "won" && (has(l.full_name) || phoneHas(l.phone))).slice(0, 4);
    out.push(...leads.map((l) => ({ type: "lead" as const, id: l.id, title: l.full_name, sub: l.phone, href: "/app/leads?focus=" + l.id })));
  }
  return out;
}
