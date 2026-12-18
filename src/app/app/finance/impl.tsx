import { SlideNav } from "@/components/slide-nav";
import { BASE_PATH } from "@/demo/base";
import { ExportButton } from "@/demo/export-button";
import Link from "next/link";
import { Download, Receipt, Wallet } from "lucide-react";
import { getContext, needOrHome } from "@/server/context";
import { byId, db, tashkentDate, tashkentTime } from "@/lib/store";
import { getT } from "@/i18n/server";
import { Card, CardHead, Empty, Initials, Money, PageHeader, Pill, Stat } from "@/components/kit";
import { can } from "@/lib/permissions";
import { debtors } from "@/server/queries/finance";
import { todayTashkent } from "@/lib/time";
import { formatPhone } from "@/lib/validation";
import { formatUZS } from "@/lib/money";
import { cn } from "@/lib/utils";
import { QuickButton } from "@/components/quick/quick-button";
import { VoidButton } from "@/components/student/student-client";
import { IncomeChart, type MonthPoint } from "@/components/finance/income-chart";
import { ExpenseDelete } from "@/components/finance/expense-delete";
import { MonthPicker } from "@/components/finance/month-picker";
import type { Key } from "@/i18n/t";


type Tab = "overview" | "payments" | "debtors" | "expenses";

const tashkentMidnight = (date: string) => Date.parse(date + "T00:00:00+05:00");

const daysAgo = (iso: string, today: string) => Math.round((Date.parse(today) - Date.parse(iso)) / 86400000);

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ tab?: string; m?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, ["payments.read", "finance.view"]);
  const { t } = await getT();
  const sp = await searchParams;
  const today = todayTashkent();
  const thisMonth = today.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") && sp.m! <= thisMonth && sp.m! >= "2020-01" ? sp.m! : thisMonth;
  const from = month + "-01";
  const toD = new Date(from + "T00:00:00Z"); toD.setUTCMonth(toD.getUTCMonth() + 1);
  const to = toD.toISOString().slice(0, 10);
  const seeProfit = can(ctx.perms, "finance.view");
  const seePayments = can(ctx.perms, "payments.read");
  const seeExpenses = seeProfit || can(ctx.perms, "expenses.write");
  const tabs: Tab[] = [...(seeProfit ? (["overview"] as Tab[]) : []), ...(seePayments ? (["payments", "debtors"] as Tab[]) : []), ...(seeExpenses ? (["expenses"] as Tab[]) : [])];
  const tab: Tab = tabs.includes(sp.tab as Tab) ? (sp.tab as Tab) : tabs[0];
  const canVoid = can(ctx.perms, "payments.void");
  const monthLabel = t(("month." + Number(month.slice(5))) as Key) + " " + month.slice(0, 4);

  const d = db();
  // Tashkent calendar month of an instant (the old session ran in Asia/Tashkent).
  const inMonth = (iso: string) => { const t = Date.parse(iso); return t >= tashkentMidnight(from) && t < tashkentMidnight(to); };
  const sum = {
    income: d.payments.reduce((a, p) => (p.status === "ok" && inMonth(p.paid_at) ? a + p.amount : a), 0),
    expenses: d.expenses.reduce((a, e) => (e.spent_on >= from && e.spent_on < to ? a + e.amount : a), 0),
    payroll_due: d.payroll.reduce((a, p) => (p.paid_at === null ? a + p.amount : a), 0),
  };
  const debtList = seePayments || seeProfit ? debtors(d, today) : [];
  let series: MonthPoint[] = [];
  let byCat: { category: string; total: number }[] = [];
  let byMethod: { method: string; total: number; n: number }[] = [];
  if (tab === "overview") {
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(from + "T00:00:00Z"); dt.setUTCMonth(dt.getUTCMonth() - i);
      months.push(dt.toISOString().slice(0, 7));
    }
    series = months.map((m) => ({
      month: m,
      label: t(("monthS." + Number(m.slice(5))) as Key),
      income: d.payments.reduce((a, p) => (p.status === "ok" && tashkentDate(p.paid_at).slice(0, 7) === m ? a + p.amount : a), 0),
      expenses: d.expenses.reduce((a, e) => (e.spent_on.slice(0, 7) === m ? a + e.amount : a), 0),
    }));
    const cat = new Map<string, number>();
    for (const e of d.expenses) if (e.spent_on >= from && e.spent_on < to) cat.set(e.category, (cat.get(e.category) ?? 0) + e.amount);
    byCat = [...cat].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
    const meth = new Map<string, { total: number; n: number }>();
    for (const p of d.payments) if (p.status === "ok" && inMonth(p.paid_at)) { const x = meth.get(p.method) ?? { total: 0, n: 0 }; x.total += p.amount; x.n++; meth.set(p.method, x); }
    byMethod = [...meth].map(([method, x]) => ({ method, total: x.total, n: x.n })).sort((a, b) => b.total - a.total);
  }
  const payments = tab === "payments"
    ? d.payments
        .filter((p) => inMonth(p.paid_at) && byId(d.students, p.student_id))
        .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at))
        .slice(0, 500)
        .map((p) => {
          const day = tashkentDate(p.paid_at);
          return {
            id: p.id, receipt_no: p.receipt_no, amount: p.amount, method: p.method as string, paid_at: day.slice(8, 10) + "." + day.slice(5, 7) + " " + tashkentTime(p.paid_at),
            status: p.status as string, void_reason: p.void_reason, student_id: p.student_id, student: byId(d.students, p.student_id)!.full_name, by: byId(d.users, p.received_by)?.full_name ?? null,
          };
        })
    : [];
  const expenses = tab === "expenses"
    ? d.expenses
        .filter((e) => e.spent_on >= from && e.spent_on < to)
        .sort((a, b) => (a.spent_on !== b.spent_on ? (a.spent_on > b.spent_on ? -1 : 1) : Date.parse(b.created_at) - Date.parse(a.created_at)))
        .slice(0, 500)
        .map((e) => ({ id: e.id, category: e.category, amount: e.amount, spent_on: e.spent_on.slice(8, 10) + "." + e.spent_on.slice(5, 7) + "." + e.spent_on.slice(0, 4), note: e.note }))
    : [];
  const data = { sum, debtList, series, byCat, byMethod, payments, expenses };

  const totalDebt = data.debtList.reduce((a, d) => a + d.debt, 0);
  const profit = data.sum.income - data.sum.expenses;
  const exportHref = (kind: string) => kind;

  return (
    <>
      <PageHeader
        title={t("nav.finance")}
        subtitle={t("fin.sub")}
        actions={<div className="flex flex-wrap gap-2"><QuickButton kind="expense" variant="outline" /><QuickButton kind="payment" /></div>}
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SlideNav id="finance-tabs" variant="seg" className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1" label={t("nav.finance")}>
          {tabs.map((k) => (
            <Link key={k} href={"?tab=" + k + "&m=" + month} scroll={false} aria-current={tab === k ? "page" : undefined}
              className={cn("tap rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap", tab === k ? "bg-surface shadow-soft" : "text-muted-foreground hover:text-foreground")}>
              {t(("fin.tab." + k) as Key)}{k === "debtors" && data.debtList.length > 0 ? " · " + data.debtList.length : ""}
            </Link>
          ))}
        </SlideNav>
        {tab !== "debtors" && <div className="ml-auto"><MonthPicker month={month} label={monthLabel} max={thisMonth} /></div>}
      </div>

      {tab === "overview" && (
        <div className="grid gap-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("fin.income")} value={<Money value={data.sum.income} unit={false} />} hint={t("fin.uzs")} tone="brand" variant="hero" icon={<Wallet />} />
            <Stat label={t("fin.expenses")} value={<Money value={data.sum.expenses} unit={false} />} hint={t("fin.uzs")} />
            <Stat label={t("fin.profit")} value={<Money value={profit} unit={false} className={profit < 0 ? "text-danger" : ""} />} hint={profit < 0 ? t("fin.loss") : t("fin.uzs")} />
            <Stat label={t("kpi.debt")} value={<Money value={totalDebt} unit={false} />} hint={t("fin.debtors", { n: data.debtList.length })} tone="danger" href="?tab=debtors" />
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHead title={t("fin.chartTitle")} hint={<span className="inline-flex items-center gap-3"><Legend color="bg-brand" label={t("fin.income")} /><Legend color="bg-chart-3" label={t("fin.expenses")} /></span>} />
              <div className="px-3 pb-4 md:px-4"><IncomeChart data={data.series} /></div>
            </Card>
            <div className="grid content-start gap-5">
              <Card>
                <CardHead title={t("fin.byMethod")} />
                {data.byMethod.length === 0 ? <p className="px-5 pb-5 text-sm text-muted-foreground">{t("fin.noPayments")}</p> : (
                  <ul className="grid gap-3 px-5 pb-5">
                    {data.byMethod.map((m) => (
                      <li key={m.method}>
                        <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{t(("pay." + m.method) as Key)} <span className="text-muted-foreground">· {m.n}</span></span><Money value={m.total} className="font-bold" /></div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: Math.max(3, Math.round((m.total / Math.max(1, data.sum.income)) * 100)) + "%" }} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <CardHead title={t("fin.byCategory")} actions={<Link href={"?tab=expenses&m=" + month} className="text-xs font-bold text-muted-foreground hover:text-foreground">{t("fin.all")}</Link>} />
                {data.byCat.length === 0 ? <p className="px-5 pb-5 text-sm text-muted-foreground">{t("fin.noExpenses")}</p> : (
                  <ul className="divide-y px-5 pb-2">
                    {data.byCat.map((c) => (
                      <li key={c.category} className="flex items-center justify-between py-2.5 text-sm"><span>{t(("exp.cat." + c.category) as Key)}</span><Money value={c.total} className="font-bold" /></li>
                    ))}
                  </ul>
                )}
              </Card>
              {data.sum.payroll_due > 0 && (
                <Link href="/app/team?tab=payroll" className="tap flex items-center gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
                  <Wallet className="size-5 text-warn" />
                  <span className="flex-1 font-semibold">{t("fin.payrollDue", { amount: formatUZS(data.sum.payroll_due) })}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "payments" && (
        <Card className="view-in">
          <CardHead title={t("fin.paymentsTitle", { n: data.payments.length })} actions={<ExportButton kind="payments" month={month} label={t("fin.export")} />} />
          {data.payments.length === 0 ? (
            <Empty icon={<Receipt className="size-6" />} title={t("fin.noPayments")} text={t("fin.noPaymentsSub")} />
          ) : (
            <ul className="divide-y border-t">
              {data.payments.map((p) => (
                <li key={p.id} className={cn("trow group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[70px_minmax(0,1.4fr)_110px_minmax(0,1fr)_140px_auto] md:px-5", p.status === "void" && "opacity-60")}>
                  <span className="num hidden text-xs font-bold text-muted-foreground md:block">#{p.receipt_no}</span>
                  <span className="flex min-w-0 items-center gap-3">
                    <Initials name={p.student} className="size-8 text-xs transition-transform duration-300 group-hover:scale-110" />
                    <span className="min-w-0">
                    <Link href={"/app/student?id=" + p.student_id} className="block truncate font-bold hover:underline">{p.student}</Link>
                    <span className="num block text-xs text-muted-foreground md:hidden">#{p.receipt_no} · {p.paid_at} · {t(("pay." + p.method) as Key)}</span>
                    </span>
                  </span>
                  <span className="num hidden text-sm text-muted-foreground md:block">{p.paid_at}</span>
                  <span className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground md:flex"><Pill tone={p.method === "cash" ? "green" : p.method === "card" ? "blue" : "gray"}>{t(("pay." + p.method) as Key)}</Pill>{p.by && <span className="truncate text-xs">{p.by}</span>}</span>
                  <span className={cn("text-right font-extrabold", p.status === "void" ? "line-through" : "text-brand-ink")}>{p.status !== "void" && "+"}<Money value={p.amount} /></span>
                  <span className="col-span-2 flex items-center justify-end gap-1 md:col-span-1">
                    {p.status === "void" ? <Pill tone="gray" className="max-w-48 truncate" >{t("pay.voided")}{p.void_reason ? ": " + p.void_reason : ""}</Pill> : (
                      <>
                        <a href={BASE_PATH + "/receipt/?id=" + p.id} target="_blank" rel="noopener" className="tap inline-flex h-8 items-center gap-1 rounded-full border bg-surface px-3 text-xs font-bold text-muted-foreground hover:border-foreground/25 hover:text-foreground"><Receipt className="size-3.5" />{t("pay.receipt")}</a>
                        {canVoid && <VoidButton paymentId={p.id} />}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "debtors" && (
        <Card className="view-in">
          <CardHead title={t("fin.debtorsTitle", { n: data.debtList.length })} hint={data.debtList.length ? t("fin.debtTotal", { amount: formatUZS(totalDebt) }) : undefined} actions={<ExportButton kind="debtors" month={month} label={t("fin.export")} />} />
          {data.debtList.length === 0 ? (
            <Empty title={t("fin.noDebtors")} text={t("fin.noDebtorsSub")} />
          ) : (
            <ul className="divide-y border-t">
              {data.debtList.map((d) => {
                const late = daysAgo(d.oldest, today);
                return (
                  <li key={d.id} className="trow group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_124px_120px_auto] md:gap-x-4 lg:grid-cols-[minmax(240px,300px)_minmax(180px,230px)_140px_140px_auto_minmax(0,1fr)] lg:gap-x-6 md:px-5 md:py-3">
                    <span className="flex min-w-0 items-center gap-3">
                      <Initials name={d.full_name} className="size-9 text-xs transition-transform duration-300 group-hover:scale-105 md:size-8" />
                      <span className="min-w-0">
                      <Link href={"/app/student?id=" + d.id} className="block truncate font-bold hover:underline">{d.full_name}</Link>
                      <span className="num block truncate text-xs text-muted-foreground">{formatPhone(d.parent_phone ?? d.phone) || "—"}{d.parent_phone ? " · " + t("student.parent").toLowerCase() : ""}</span>
                      </span>
                    </span>
                    <span className="hidden truncate text-sm text-muted-foreground md:block">{d.groups ?? "—"}</span>
                    <span className="hidden md:block"><Pill tone={late > 30 ? "red" : late > 7 ? "amber" : "gray"}>{late > 0 ? t("fin.lateDays", { n: late }) : t("fin.dueToday")}</Pill></span>
                    <Money value={d.debt} className="text-right text-sm font-extrabold text-danger md:text-base" />
                    <span className="col-span-2 flex flex-wrap items-center justify-between gap-2 pl-12 md:col-span-1 md:justify-end md:pl-0">
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5 md:hidden">
                        {d.groups && <span className="max-w-[160px] truncate rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground/80">{d.groups}</span>}
                        <Pill tone={late > 30 ? "red" : late > 7 ? "amber" : "gray"} className="h-5 px-2 text-[11px]">{late > 0 ? t("fin.lateDays", { n: late }) : t("fin.dueToday")}</Pill>
                      </span>
                      <QuickButton kind="payment" variant="outline" preset={{ studentId: d.id, amount: d.debt }} label={t("fin.take")} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === "expenses" && (
        <Card className="view-in">
          <CardHead title={t("fin.expensesTitle")} hint={t("fin.debtTotal", { amount: formatUZS(data.sum.expenses) })} actions={<ExportButton kind="expenses" month={month} label={t("fin.export")} />} />
          {data.expenses.length === 0 ? (
            <Empty title={t("fin.noExpenses")} text={t("fin.noExpensesSub")} action={<QuickButton kind="expense" />} />
          ) : (
            <ul className="divide-y border-t">
              {data.expenses.map((e) => (
                <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 md:grid-cols-[110px_160px_minmax(0,1fr)_140px_auto] md:px-5">
                  <span className="num hidden text-sm text-muted-foreground md:block">{e.spent_on}</span>
                  <span className="min-w-0 font-semibold">{t(("exp.cat." + e.category) as Key)}<span className="num block text-xs font-normal text-muted-foreground md:hidden">{e.spent_on}{e.note ? " · " + e.note : ""}</span></span>
                  <span className="hidden truncate text-sm text-muted-foreground md:block">{e.note ?? ""}</span>
                  <Money value={e.amount} className="text-right font-bold" />
                  <ExpenseDelete id={e.id} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><span className={cn("size-2.5 rounded-[3px]", color)} />{label}</span>;
}
