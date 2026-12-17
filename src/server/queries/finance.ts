import type { Q } from "@/lib/db";

export type Debtor = { id: string; full_name: string; phone: string | null; debt: number; oldest: string; groups: string | null; parent_phone: string | null };

/** Per-student debt as of a date: invoices due by then minus all payments, oldest unpaid due date via running sum. */
export async function debtors(q: Q, orgId: string, today: string): Promise<Debtor[]> {
  return q<Debtor>(
    `with inv as (
       select student_id, id, due_date, amount - discount as net,
              sum(amount - discount) over (partition by student_id order by due_date, id) as run
         from invoices where org_id = $1 and status = 'ok' and due_date <= $2
     ), paid as (
       select student_id, sum(amount) as paid from payments where org_id = $1 and status = 'ok' group by student_id
     ), agg as (
       select i.student_id, max(i.run) as due, coalesce(max(p.paid), 0) as paid,
              min(i.due_date) filter (where i.run > coalesce(p.paid, 0)) as oldest
         from inv i left join paid p using (student_id) group by i.student_id
     )
     select s.id, s.full_name, s.phone, (a.due - a.paid)::bigint as debt, a.oldest, par.phone as parent_phone,
            (select string_agg(g.name, ', ') from enrollments e join groups g on g.id = e.group_id where e.student_id = s.id and e.active) as groups
       from agg a join students s on s.id = a.student_id left join parents par on par.id = s.parent_id
      where a.due - a.paid > 0 and s.archived_at is null
      order by debt desc`,
    [orgId, today],
  );
}
