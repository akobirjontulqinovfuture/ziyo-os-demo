import { notFound } from "next/navigation";
import { getContext } from "@/server/context";
import { byId, db, studentGroupNames, tashkentDate, tashkentTime } from "@/lib/store";
import { todayTashkent } from "@/lib/time";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand";
import { formatUZS } from "@/lib/money";
import { formatPhone, uuid } from "@/lib/validation";
import { PrintButton } from "./print-button";
import type { Key } from "@/i18n/t";

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4 py-1.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="text-right font-semibold">{v}</span></div>;
}


export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const ctx = await getContext();
  const { t } = await getT();
  const d = db();
  const p = byId(d.payments, id);
  const s = p ? byId(d.students, p.student_id) : undefined;
  const day = p ? tashkentDate(p.paid_at) : "";
  const r = p && s ? {
    receipt_no: p.receipt_no, amount: p.amount, method: p.method as string,
    paid_at: day.slice(8, 10) + "." + day.slice(5, 7) + "." + day.slice(0, 4) + " " + tashkentTime(p.paid_at),
    status: p.status as string, void_reason: p.void_reason, note: p.note, student: s.full_name, phone: s.phone,
    groups: studentGroupNames(d, s.id), by: byId(d.users, p.received_by)?.full_name ?? null,
    org: d.org.name, org_phone: d.settings.contact_phone ?? d.org.phone, address: d.settings.address,
    balance: d.payments.reduce((a, x) => (x.student_id === s.id && x.status === "ok" ? a + x.amount : a), 0)
      - d.invoices.reduce((a, i) => (i.student_id === s.id && i.status === "ok" && i.due_date <= todayTashkent() ? a + i.amount - i.discount : a), 0),
  } : null;
  if (!r) notFound();
  return (
    <main className="grid min-h-dvh place-items-start justify-center bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="w-full max-w-[380px]">
        <article className="relative overflow-hidden rounded-[20px] border border-black/[0.06] bg-surface dark:border-white/[0.06] p-6 shadow-soft print:border-0 print:shadow-none">
          {r.status === "void" && <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-12 rounded-xl border-4 border-danger px-4 py-1 text-3xl font-black tracking-widest text-danger/70 uppercase">{t("pay.voided")}</span></div>}
          <div className="flex items-start justify-between">
            <div>
              <p className="font-heading text-lg font-extrabold">{r.org}</p>
              {r.address && <p className="text-xs text-muted-foreground">{r.address}</p>}
              {r.org_phone && <p className="num text-xs text-muted-foreground">{formatPhone(r.org_phone)}</p>}
            </div>
            <span className="num rounded-lg bg-muted px-2 py-1 text-xs font-bold">#{r.receipt_no}</span>
          </div>
          <div className="my-5 border-t border-dashed" />
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("receipt.amount")}</p>
          <p className="num font-heading text-[34px] leading-tight font-extrabold tracking-[-0.03em]">{formatUZS(r.amount)}</p>
          <div className="mt-4 divide-y">
            <Row k={t("receipt.student")} v={r.student} />
            {r.groups && <Row k={t("student.group")} v={r.groups} />}
            <Row k={t("receipt.date")} v={<span className="num">{r.paid_at}</span>} />
            <Row k={t("pay.method")} v={t(("pay." + r.method) as Key)} />
            {r.by && <Row k={t("receipt.by")} v={r.by} />}
            {r.note && <Row k={t("pay.note")} v={r.note} />}
            {r.status === "ok" && <Row k={t("receipt.balance")} v={<span className="num">{r.balance < 0 ? "−" + formatUZS(-r.balance) : r.balance > 0 ? "+" + formatUZS(r.balance) : t("portal.paid")}</span>} />}
            {r.void_reason && <Row k={t("pay.voidReason")} v={r.void_reason} />}
          </div>
          <div className="my-5 border-t border-dashed" />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>{t("receipt.footer")}</span><Logo compact className="h-4 opacity-70" /></div>
        </article>
        <div className="mt-4 flex justify-center gap-2 print:hidden"><PrintButton /></div>
      </div>
    </main>
  );
}
