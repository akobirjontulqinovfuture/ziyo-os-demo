import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Phone } from "lucide-react";
import { getContext } from "@/server/context";
import { loadStudent } from "@/server/queries/student";
import { getT } from "@/i18n/server";
import { Card, CardHead, Money, Pill, Empty, Initials } from "@/components/kit";
import { can } from "@/lib/permissions";
import { formatPhone, uuid } from "@/lib/validation";
import { formatUZS } from "@/lib/money";
import { cn } from "@/lib/utils";
import { QuickButton } from "@/components/quick/quick-button";
import { StudentActions, EnrollButton, NotesBox, ParentCard, LeaveGroupButton, VoidButton, DiscountButton } from "@/components/student/student-client";
import { History } from "@/components/student/history";
import { integrationStatus } from "@/lib/integrations/status";
import type { Key } from "@/i18n/t";


const DOT: Record<string, string> = { present: "bg-brand", late: "bg-warn", absent: "bg-danger", excused: "bg-info" };

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const ctx = await getContext();
  const data = await loadStudent(ctx, id);
  if (!data) notFound();
  const { t } = await getT();
  const { s, money } = data;
  const write = can(ctx.perms, "students.write");
  const dayNames = ["", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
  const pct = data.stats.total ? Math.round((data.stats.present / data.stats.total) * 100) : null;

  return (
    <>
      <Link href="/app/students" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />{t("nav.students")}</Link>
      <div className="card-elevated mb-6 flex flex-col gap-4 rounded-[24px] border border-black/[0.07] bg-surface p-4 sm:p-5 md:flex-row md:items-center md:justify-between dark:border-white/[0.08]">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <Initials name={s.full_name} className="size-14 text-lg sm:size-16 sm:text-xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[24px] leading-tight font-extrabold tracking-[-0.03em] sm:text-[28px] md:text-[32px]">{s.full_name}</h1>
              <Pill tone={s.status === "active" ? "green" : s.status === "paused" ? "amber" : "gray"}>{t(("student.status." + s.status) as Key)}</Pill>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:text-sm">
              {s.phone && <a href={"tel:" + s.phone} className="num inline-flex items-center gap-1.5 font-semibold text-foreground/80 hover:text-foreground"><Phone className="size-3.5 text-brand-ink" />{formatPhone(s.phone)}</a>}
              <span className="num">{t("student.since", { date: s.created_at.slice(0, 10) })}</span>
              {s.source && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">{["instagram", "telegram", "friend", "banner", "walkin", "other"].includes(s.source) ? t(("lead.src." + s.source) as Key) : s.source}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>*:first-child]:flex-1">
          {money && <QuickButton kind="payment" preset={{ studentId: s.id, amount: money.debt || undefined }} label={t("quick.payment")} />}
          {write && <StudentActions student={{ id: s.id, fullName: s.full_name, phone: s.phone, birthDate: s.birth_date, status: s.status, parentName: data.parent?.full_name ?? "", parentPhone: data.parent?.phone ?? "" }} />}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {money && (
          <div className="lift rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft dark:border-white/[0.06]">
            <div className="text-[13px] font-medium text-muted-foreground">{t("student.debt")}</div>
            <div className={cn("num mt-1.5 font-heading text-2xl font-extrabold tracking-[-0.03em]", money.debt > 0 ? "text-danger" : "text-brand-ink")}>{money.debt > 0 ? formatUZS(money.debt) : t("student.noDebt")}</div>
            {money.balance < 0 && <div className="mt-1 text-xs text-muted-foreground">{t("student.advance", { amount: formatUZS(-money.balance) })}</div>}
            {money.invoices.length > 0 && (
              <div className="mt-2.5 flex gap-[3px]" aria-hidden>
                {money.invoices.slice(-12).map((iv) => <span key={iv.id} className={cn("h-2.5 min-w-1.5 flex-1 rounded-[3px]", iv.state === "paid" ? "bg-brand" : iv.state === "partial" ? "bg-warn" : "bg-danger/80")} />)}
              </div>
            )}
          </div>
        )}
        <div className="lift rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft dark:border-white/[0.06]">
          <div className="text-[13px] font-medium text-muted-foreground">{t("student.attendance30")}</div>
          <div className="num mt-1.5 font-heading text-2xl font-extrabold tracking-[-0.03em]">{pct === null ? "—" : pct + "%"}</div>
          <div className="mt-1 text-xs text-muted-foreground">{t("student.lessonsOf", { a: data.stats.present, b: data.stats.total })}</div>
          {data.attendance.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-[3px]" aria-hidden>
              {data.attendance.slice(0, 14).reverse().map((a, i) => <span key={i} className={cn("h-2.5 min-w-1.5 flex-1 rounded-[3px]", DOT[a.status])} />)}
            </div>
          )}
        </div>
        <div className="lift rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft dark:border-white/[0.06]">
          <div className="text-[13px] font-medium text-muted-foreground">{t("student.avgGrade")}</div>
          <div className="num mt-1.5 font-heading text-2xl font-extrabold tracking-[-0.03em]">{data.stats.avgGrade ?? "—"}</div>
          <div className="mt-1 text-xs text-muted-foreground">{t("student.gradeScale")}</div>
          {data.stats.avgGrade != null && (
            <div className="mt-2.5 flex gap-[3px]" aria-hidden>
              {[1, 2, 3, 4, 5].map((g) => <span key={g} className={cn("h-2.5 flex-1 rounded-[3px]", g <= Math.round(Number(data.stats.avgGrade)) ? "bg-brand" : "bg-muted")} />)}
            </div>
          )}
        </div>
        <div className="lift rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft dark:border-white/[0.06]">
          <div className="text-[13px] font-medium text-muted-foreground">{t("student.groups")}</div>
          <div className="num mt-1.5 font-heading text-2xl font-extrabold tracking-[-0.03em]">{data.enrollments.length}</div>
          {data.enrollments.length > 0 && <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{data.enrollments.map((e) => e.group).filter(Boolean).join(", ")}</div>}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <Card>
            <CardHead title={t("student.groups")} actions={write ? <EnrollButton studentId={s.id} /> : null} className="flex-nowrap" />
            {data.enrollments.length === 0 ? (
              <Empty title={t("students.noGroup")} text={t("student.noGroupHint")} />
            ) : (
              <ul className="divide-y border-t">
                {data.enrollments.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <Link href={"/app/group?id=" + e.group_id} className="font-bold hover:underline">{e.group}</Link>
                      <div className="truncate text-xs text-muted-foreground">
                        {e.course} · {e.days.map((d) => dayNames[d]).join(", ")} {e.start}{e.teacher ? " · " + e.teacher : ""}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <Money value={e.price} className="font-bold" />
                      {e.discount_percent > 0 && <div className="text-brand-ink">−{e.discount_percent}%</div>}
                    </div>
                    {write && <LeaveGroupButton enrollmentId={e.id} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {money && (
            <Card>
              <CardHead title={t("student.payments")} hint={t("student.paymentsHint")} />
              <div className="grid gap-5 border-t p-4 sm:p-5 md:grid-cols-2 [&>*]:min-w-0">
                <div>
                  <h3 className="mb-2 text-xs font-bold text-muted-foreground uppercase">{t("student.invoices")}</h3>
                  {money.invoices.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
                    <ul className="grid gap-1.5">
                      {money.invoices.map((i) => (
                        <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold">{(i as unknown as { period: string }).period.slice(0, 7)}</div>
                            <div className="text-[11px] text-muted-foreground">{t("student.due", { date: i.dueDate })}{i.discount > 0 ? " · " + t("student.discount", { amount: formatUZS(i.discount) }) : ""}</div>
                          </div>
                          <div className="text-right">
                            <Money value={i.net} className="text-sm font-bold" />
                            <div className="mt-0.5"><Pill tone={i.state === "paid" ? "green" : i.state === "partial" ? "amber" : "red"} className="h-5 text-[10px]">{t(("inv." + i.state) as Key)}{i.state === "partial" ? " · " + formatUZS(i.left, false) : ""}</Pill></div>
                          </div>
                          {can(ctx.perms, "payments.write") && i.state !== "paid" && <DiscountButton invoiceId={i.id} current={i.discount} max={i.amount} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="mb-2 text-xs font-bold text-muted-foreground uppercase">{t("student.paid")}</h3>
                  {money.payments.length === 0 ? <p className="text-sm text-muted-foreground">{t("student.noPayments")}</p> : (
                    <ul className="grid gap-1.5">
                      {money.payments.map((p) => (
                        <li key={p.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", p.status === "void" && "opacity-60")}>
                          <div className="min-w-0 flex-1">
                            <Link href={"/receipt?id=" + p.id} target="_blank" className="text-sm font-bold hover:underline">#{p.receipt_no}</Link>
                            <span className="ml-2 text-[11px] text-muted-foreground">{p.paid_at.slice(0, 10)} · {t(("pay." + p.method) as Key)}</span>
                            {p.status === "void" && <div className="text-[11px] text-danger">{t("pay.voided")}: {p.void_reason}</div>}
                          </div>
                          <Money value={p.amount} className={cn("text-sm font-bold", p.status === "void" && "line-through")} />
                          {p.status === "ok" && can(ctx.perms, "payments.void") && <VoidButton paymentId={p.id} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card>
            <CardHead title={t("student.attendance")} hint={t("student.attendanceHint")} />
            {data.attendance.length === 0 ? <Empty title={t("student.noAttendance")} /> : (
              <div className="border-t px-5 py-4">
                <div className="mb-4 flex flex-wrap gap-1" aria-label={t("student.attendance")}>
                  {data.attendance.slice(0, 40).reverse().map((a, i) => (
                    <span key={i} title={a.date + " · " + t(("att." + a.status) as Key)} className={cn("size-4 rounded-[5px] transition-transform hover:scale-125", DOT[a.status])} />
                  ))}
                </div>
                <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
                  {(["present", "late", "absent", "excused"] as const).map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5"><span className={cn("size-2.5 rounded-[3px]", DOT[k])} />{t(("att." + k) as Key)}</span>
                  ))}
                </div>
                <ul className="grid gap-1">
                  {data.attendance.slice(0, 8).map((a, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <span className="num w-20 shrink-0 text-xs text-muted-foreground">{a.date}</span>
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOT[a.status])} />
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{t(("att." + a.status) as Key)}</span>
                        <span className="text-muted-foreground"> · {a.group}</span>
                        {a.comment && <span className="block text-xs text-muted-foreground italic">“{a.comment}”</span>}
                      </span>
                      {a.grade && <span className="num rounded-md bg-muted px-1.5 text-xs font-bold">{a.grade}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {data.history.length > 0 && (
            <Card>
              <CardHead title={t("student.history")} hint={t("student.historyHint")} />
              <History rows={data.history} />
            </Card>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <ParentCard parent={data.parent} canWrite={write} telegram={integrationStatus().telegram} />
          <Card>
            <CardHead title={t("student.notes")} />
            <div className="px-5 pb-5"><NotesBox studentId={s.id} initial={s.notes ?? ""} disabled={!write} /></div>
          </Card>
        </div>
      </div>
    </>
  );
}
