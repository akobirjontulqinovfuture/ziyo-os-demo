"use client";
// CSV export computed in the browser (the server version streams .xlsx). Same queries, same RLS.
import { getContext } from "@/server/context";
import { asUser } from "@/lib/db";
import { can } from "@/lib/permissions";
import { debtors } from "@/server/queries/finance";
import { todayTashkent } from "@/lib/time";
import { formatPhone } from "@/lib/validation";
import { getT } from "@/i18n/server";
import type { Key } from "@/i18n/t";

type Col = { header: string; key: string; width: number; money?: boolean };

export async function downloadExport(kind: string, m: string) {
  const ctx = await getContext();
  const { t } = await getT();
  const month = /^\d{4}-\d{2}$/.test(m) ? m : todayTashkent().slice(0, 7);
  const from = month + "-01";
  const toD = new Date(from + "T00:00:00Z"); toD.setUTCMonth(toD.getUTCMonth() + 1);
  const to = toD.toISOString().slice(0, 10);

  const allowed =
    (kind === "payments" || kind === "debtors") ? can(ctx.perms, "payments.read") || can(ctx.perms, "finance.view")
    : kind === "expenses" ? can(ctx.perms, "finance.view") || can(ctx.perms, "expenses.write")
    : kind === "students" ? can(ctx.perms, "students.read")
    : false;
  if (!allowed) throw new Error("forbidden");

  let cols: Col[] = [];
  let rows: Record<string, unknown>[] = [];
  await asUser(ctx.userId, async (q) => {
    if (kind === "payments") {
      cols = [
        { header: t("export.receipt"), key: "receipt_no", width: 10 }, { header: t("receipt.date"), key: "paid_at", width: 18 },
        { header: t("receipt.student"), key: "student", width: 28 }, { header: t("pay.amount"), key: "amount", width: 16, money: true },
        { header: t("pay.method"), key: "method", width: 12 }, { header: t("receipt.by"), key: "by", width: 22 },
        { header: t("student.statusLabel"), key: "status", width: 14 }, { header: t("pay.note"), key: "note", width: 30 },
      ];
      rows = (await q<Record<string, unknown> & { method: string; status: string }>(
        "select p.receipt_no, to_char(p.paid_at, 'DD.MM.YYYY HH24:MI') as paid_at, s.full_name as student, p.amount, p.method::text as method, u.full_name as by, p.status::text as status, coalesce(p.void_reason, p.note) as note " +
          "from payments p join students s on s.id = p.student_id left join users u on u.id = p.received_by where p.org_id = $1 and p.paid_at >= $2::date and p.paid_at < $3::date order by p.paid_at",
        [ctx.org.id, from, to],
      )).map((r) => ({ ...r, method: t(("pay." + r.method) as Key), status: r.status === "void" ? t("pay.voided") : "OK" }));
    } else if (kind === "debtors") {
      cols = [
        { header: t("receipt.student"), key: "full_name", width: 28 }, { header: t("student.phone"), key: "phone", width: 18 },
        { header: t("student.parentPhone"), key: "parent_phone", width: 18 }, { header: t("student.group"), key: "groups", width: 26 },
        { header: t("export.oldest"), key: "oldest", width: 14 }, { header: t("student.debt"), key: "debt", width: 16, money: true },
      ];
      rows = (await debtors(q, ctx.org.id, todayTashkent())).map((d) => ({ ...d, phone: formatPhone(d.phone), parent_phone: formatPhone(d.parent_phone) }));
    } else if (kind === "expenses") {
      cols = [
        { header: t("exp.date"), key: "spent_on", width: 14 }, { header: t("exp.category"), key: "category", width: 16 },
        { header: t("exp.amount"), key: "amount", width: 16, money: true }, { header: t("exp.note"), key: "note", width: 40 },
      ];
      rows = (await q<Record<string, unknown> & { category: string }>(
        "select to_char(spent_on, 'DD.MM.YYYY') as spent_on, category, amount, note from expenses where org_id = $1 and spent_on >= $2::date and spent_on < $3::date order by spent_on",
        [ctx.org.id, from, to],
      )).map((r) => ({ ...r, category: t(("exp.cat." + r.category) as Key) }));
    } else {
      cols = [
        { header: t("student.fullName"), key: "full_name", width: 28 }, { header: t("student.phone"), key: "phone", width: 18 },
        { header: t("student.group"), key: "groups", width: 28 }, { header: t("student.parentName"), key: "parent", width: 24 },
        { header: t("student.parentPhone"), key: "parent_phone", width: 18 }, { header: t("student.statusLabel"), key: "status", width: 14 },
      ];
      rows = (await q<Record<string, unknown> & { phone: string | null; parent_phone: string | null; status: string }>(
        "select s.full_name, s.phone, (select string_agg(g.name, ', ') from enrollments e join groups g on g.id = e.group_id where e.student_id = s.id and e.active) as groups, " +
          "p.full_name as parent, p.phone as parent_phone, s.status::text as status from students s left join parents p on p.id = s.parent_id where s.org_id = $1 and s.archived_at is null order by s.full_name",
        [ctx.org.id],
      )).map((r) => ({ ...r, phone: formatPhone(r.phone), parent_phone: formatPhone(r.parent_phone), status: t(("student.status." + r.status) as Key) }));
    }
  });


  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [cols.map((c) => esc(c.header)).join(",")];
  for (const r of rows) lines.push(cols.map((c) => esc(r[c.key])).join(","));
  const moneyCol = cols.find((c) => c.money);
  if (moneyCol && rows.length) {
    const total = rows.reduce((a, r) => a + Number(r[moneyCol.key] ?? 0), 0);
    lines.push(cols.map((c, i) => (i === 0 ? esc(t("export.total")) : c === moneyCol ? String(total) : "")).join(","));
  }
  const name = "ziyo-" + kind + (kind === "students" || kind === "debtors" ? "-" + todayTashkent() : "-" + month) + ".csv";
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return { name, rows: rows.length };
}
