"use client";
// CSV export computed in the browser (the server version streams .xlsx). Same queries, same RLS.
import { getContext } from "@/server/context";
import { byId, db, tashkentDate, tashkentTime } from "@/lib/store";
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
  const d = db();
  const inMonth = (iso: string) => { const x = Date.parse(iso); return x >= Date.parse(from + "T00:00:00+05:00") && x < Date.parse(to + "T00:00:00+05:00"); };
  const fmtDay = (iso: string) => { const day = tashkentDate(iso); return day.slice(8, 10) + "." + day.slice(5, 7) + "." + day.slice(0, 4); };
  const groupsOf = (studentId: string) => {
    const names = d.enrollments.filter((e) => e.student_id === studentId && e.active).map((e) => byId(d.groups, e.group_id)?.name).filter((n): n is string => !!n);
    return names.length ? names.join(", ") : null;
  };
  if (kind === "payments") {
    cols = [
      { header: t("export.receipt"), key: "receipt_no", width: 10 }, { header: t("receipt.date"), key: "paid_at", width: 18 },
      { header: t("receipt.student"), key: "student", width: 28 }, { header: t("pay.amount"), key: "amount", width: 16, money: true },
      { header: t("pay.method"), key: "method", width: 12 }, { header: t("receipt.by"), key: "by", width: 22 },
      { header: t("student.statusLabel"), key: "status", width: 14 }, { header: t("pay.note"), key: "note", width: 30 },
    ];
    rows = d.payments
      .filter((p) => inMonth(p.paid_at) && byId(d.students, p.student_id))
      .sort((a, b) => Date.parse(a.paid_at) - Date.parse(b.paid_at))
      .map((p) => ({
        receipt_no: p.receipt_no, paid_at: fmtDay(p.paid_at) + " " + tashkentTime(p.paid_at), student: byId(d.students, p.student_id)!.full_name, amount: p.amount,
        method: t(("pay." + p.method) as Key), by: byId(d.users, p.received_by)?.full_name ?? null, status: p.status === "void" ? t("pay.voided") : "OK", note: p.void_reason ?? p.note,
      }));
  } else if (kind === "debtors") {
    cols = [
      { header: t("receipt.student"), key: "full_name", width: 28 }, { header: t("student.phone"), key: "phone", width: 18 },
      { header: t("student.parentPhone"), key: "parent_phone", width: 18 }, { header: t("student.group"), key: "groups", width: 26 },
      { header: t("export.oldest"), key: "oldest", width: 14 }, { header: t("student.debt"), key: "debt", width: 16, money: true },
    ];
    rows = debtors(d, todayTashkent()).map((x) => ({ ...x, phone: formatPhone(x.phone), parent_phone: formatPhone(x.parent_phone) }));
  } else if (kind === "expenses") {
    cols = [
      { header: t("exp.date"), key: "spent_on", width: 14 }, { header: t("exp.category"), key: "category", width: 16 },
      { header: t("exp.amount"), key: "amount", width: 16, money: true }, { header: t("exp.note"), key: "note", width: 40 },
    ];
    rows = d.expenses
      .filter((e) => e.spent_on >= from && e.spent_on < to)
      .sort((a, b) => (a.spent_on < b.spent_on ? -1 : a.spent_on > b.spent_on ? 1 : 0))
      .map((e) => ({ spent_on: e.spent_on.slice(8, 10) + "." + e.spent_on.slice(5, 7) + "." + e.spent_on.slice(0, 4), category: t(("exp.cat." + e.category) as Key), amount: e.amount, note: e.note }));
  } else {
    cols = [
      { header: t("student.fullName"), key: "full_name", width: 28 }, { header: t("student.phone"), key: "phone", width: 18 },
      { header: t("student.group"), key: "groups", width: 28 }, { header: t("student.parentName"), key: "parent", width: 24 },
      { header: t("student.parentPhone"), key: "parent_phone", width: 18 }, { header: t("student.statusLabel"), key: "status", width: 14 },
    ];
    rows = d.students
      .filter((s) => !s.archived_at)
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
      .map((s) => {
        const p = byId(d.parents, s.parent_id);
        return { full_name: s.full_name, phone: formatPhone(s.phone), groups: groupsOf(s.id), parent: p?.full_name ?? null, parent_phone: formatPhone(p?.phone ?? null), status: t(("student.status." + s.status) as Key) };
      });
  }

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
