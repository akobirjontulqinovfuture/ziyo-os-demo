import crypto from "@/demo/crypto";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, MessageCircle, Phone } from "lucide-react";
import { addDay, byId, db, tashkentDate, type DB } from "@/lib/store";
import { todayTashkent } from "@/lib/time";
import { clientIp, rateLimit } from "@/server/context";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand";
import { LocaleSwitch } from "@/components/locale-switch";
import { formatUZS } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { botLink } from "@/lib/integrations/telegram";
import { checkoutLinks } from "@/lib/integrations/checkout";
import { cn } from "@/lib/utils";
import { TelegramOff } from "./telegram-off";
import type { Key } from "@/i18n/t";


type Child = {
  id: string; name: string;
  groups: { name: string; course: string; days: number[]; start: string; duration: number; teacher: string | null; room: string | null }[];
  upcoming: { date: string; start: string; group: string; status: string; room: string | null }[];
  attendance: { date: string; group: string; status: "present" | "absent" | "late" | "excused"; grade: number | null; comment: string | null }[];
  due_total: number; paid_total: number;
  payments: { date: string; amount: number; receipt_no: number }[];
  next_invoice: { period: string; amount: number; due: string } | null;
  pay: { invoice_id: string; amount: number; due: string } | null;
};
type Portal = { parent: { name: string | null; telegram_opt_in: boolean; link_code: string | null }; center: { name: string; phone: string | null; telegram: string | null; address: string | null }; children: Child[] };

const DAY: Key[] = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];
const DOT: Record<string, string> = { present: "bg-brand", late: "bg-warn", absent: "bg-danger", excused: "bg-info" };
const fmtDate = (iso: string) => iso.slice(8, 10) + "." + iso.slice(5, 7);

type PayTarget = { invoice_id: string; amount: number; due: string } | null;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Port of app.portal_pay_target: the oldest invoice not yet covered by payments (FIFO), with what is left of it. */
function portalPayTarget(d: DB, studentId: string): PayTarget {
  const paid = d.payments.reduce((s, p) => (p.student_id === studentId && p.status === "ok" ? s + p.amount : s), 0);
  const inv = d.invoices.filter((i) => i.student_id === studentId && i.status === "ok").sort((a, b) => cmp(a.due_date, b.due_date) || cmp(a.id, b.id));
  let run = 0;
  for (const i of inv) {
    const net = i.amount - i.discount;
    run += net;
    if (run > paid) return { invoice_id: i.id, amount: Math.min(run - paid, net), due: i.due_date };
  }
  return null;
}

/** Port of app.portal(token_hash): one parent and only their own children, or null for an unknown token. */
function portal(hash: string): Portal | null {
  if (!hash || hash.length !== 64) return null;
  const d = db();
  const par = d.parents.find((x) => x.portal_token_hash === hash);
  if (!par) return null;
  const today = todayTashkent();
  const week = addDay(today, 7);
  const children: Child[] = d.students
    .filter((st) => st.parent_id === par.id && st.archived_at === null)
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .map((st) => {
      const active = d.enrollments.filter((e) => e.student_id === st.id && e.active);
      const groupIds = new Set(active.map((e) => e.group_id));
      const groups = active.flatMap((e) => {
        const g = byId(d.groups, e.group_id);
        if (!g) return [];
        const c = byId(d.courses, g.course_id);
        if (!c) return [];
        return [{ name: g.name, course: c.name, days: g.days, start: g.start_time, duration: g.duration_min, teacher: byId(d.teachers, g.teacher_id)?.full_name ?? null, room: byId(d.rooms, g.room_id)?.name ?? null }];
      });
      const upcoming = d.lessons
        .filter((l) => groupIds.has(l.group_id) && l.date >= today && l.date <= week)
        .sort((a, b) => cmp(a.date, b.date) || cmp(a.start_time, b.start_time))
        .slice(0, 10)
        .map((l) => ({ date: l.date, start: l.start_time, group: byId(d.groups, l.group_id)!.name, status: l.status, room: byId(d.rooms, l.room_id)?.name ?? null }));
      const attendance = d.attendance
        .filter((a) => a.student_id === st.id)
        .flatMap((a) => {
          const l = byId(d.lessons, a.lesson_id);
          const g = l && byId(d.groups, l.group_id);
          return l && g ? [{ date: l.date, group: g.name, status: a.status, grade: a.grade, comment: a.comment }] : [];
        })
        .sort((a, b) => cmp(b.date, a.date))
        .slice(0, 30);
      const okInv = d.invoices.filter((i) => i.student_id === st.id && i.status === "ok");
      const okPay = d.payments.filter((x) => x.student_id === st.id && x.status === "ok");
      const next = okInv.filter((i) => i.due_date > today).sort((a, b) => cmp(a.due_date, b.due_date))[0];
      return {
        id: st.id,
        name: st.full_name,
        groups,
        upcoming,
        attendance,
        due_total: okInv.filter((i) => i.due_date <= today).reduce((s, i) => s + i.amount - i.discount, 0),
        paid_total: okPay.reduce((s, x) => s + x.amount, 0),
        payments: okPay.sort((a, b) => cmp(b.paid_at, a.paid_at)).slice(0, 6).map((x) => ({ date: tashkentDate(x.paid_at), amount: x.amount, receipt_no: x.receipt_no })),
        next_invoice: next ? { period: next.period, amount: next.amount - next.discount, due: next.due_date } : null,
        pay: portalPayTarget(d, st.id),
      };
    });
  return {
    parent: { name: par.full_name, telegram_opt_in: par.telegram_opt_in && par.telegram_chat_id !== null, link_code: par.telegram_link_code },
    center: { name: d.org.name, phone: d.settings.contact_phone ?? d.org.phone, telegram: d.settings.contact_telegram, address: d.settings.address },
    children,
  };
}

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  if (!(await rateLimit("portal:" + (await clientIp()), 120, 600))) notFound();
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const data = portal(hash);
  if (!data) notFound();
  const { t } = await getT();
  const tg = botLink(data.parent.link_code);
  const site = "";

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Logo className="h-6" />
          <span className="ml-auto"><LocaleSwitch /></span>
        </div>
      </header>
      <main className="mx-auto grid max-w-2xl gap-5 px-4 pt-6 pb-16">
        <section>
          <p className="text-sm font-semibold text-muted-foreground">{data.center.name}</p>
          <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.03em]">{data.parent.name ? t("portal.hello", { name: data.parent.name.split(" ")[0] }) : t("portal.helloAnon")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("portal.sub")}</p>
        </section>

        {data.children.length === 0 && <p className="rounded-[20px] border border-black/[0.06] bg-surface dark:border-white/[0.06] p-6 text-center text-sm text-muted-foreground">{t("portal.noChildren")}</p>}

        {data.children.map((c) => {
          const balance = c.paid_total - c.due_total;
          const marked = c.attendance.length;
          const came = c.attendance.filter((a) => a.status === "present" || a.status === "late").length;
          const grades = c.attendance.filter((a) => a.grade).map((a) => a.grade!);
          const avg = grades.length ? (grades.reduce((s, g) => s + g, 0) / grades.length).toFixed(1) : null;
          const comments = c.attendance.filter((a) => a.comment).slice(0, 3);
          const links = c.pay ? checkoutLinks(c.pay.invoice_id, c.pay.amount, site + "/p?token=" + token) : {};
          return (
            <article key={c.id} className="overflow-hidden rounded-[20px] border border-black/[0.06] bg-surface dark:border-white/[0.06] shadow-soft">
              <div className="border-b px-5 pt-5 pb-4">
                <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em]">{c.name}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{c.groups.map((g) => g.name + " · " + g.course).join(", ") || t("portal.noGroup")}</p>
              </div>

              <div className={cn("flex flex-wrap items-center gap-3 px-5 py-4", balance < 0 ? "bg-danger-soft" : "bg-brand-soft")}>
                <div className="flex-1">
                  <p className={cn("text-xs font-bold tracking-wide uppercase", balance < 0 ? "text-danger" : "text-brand-ink")}>{t("portal.payment")}</p>
                  <p className="num mt-0.5 text-xl font-extrabold">{balance < 0 ? t("portal.owes", { amount: formatUZS(-balance) }) : balance > 0 ? t("portal.advance", { amount: formatUZS(balance) }) : t("portal.paid")}</p>
                  {c.next_invoice && <p className="mt-0.5 text-[13px] text-muted-foreground">{t("portal.next", { amount: formatUZS(c.next_invoice.amount), date: fmtDate(c.next_invoice.due) })}</p>}
                </div>
                {(links.click || links.payme) && (
                  <div className="flex gap-2">
                    {links.click && <a href={links.click} className="tap inline-flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-bold text-surface">Click</a>}
                    {links.payme && <a href={links.payme} className="tap inline-flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-bold text-surface">Payme</a>}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 divide-x border-y">
                <div className="px-5 py-4">
                  <p className="text-xs font-semibold text-muted-foreground">{t("portal.attendance")}</p>
                  <p className="num mt-0.5 text-2xl font-extrabold">{marked ? Math.round((came / marked) * 100) + "%" : "—"}</p>
                  <p className="text-xs text-muted-foreground">{marked ? t("portal.cameOf", { a: came, b: marked }) : t("student.noAttendance")}</p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-semibold text-muted-foreground">{t("student.avgGrade")}</p>
                  <p className="num mt-0.5 text-2xl font-extrabold">{avg ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">{t("student.gradeScale")}</p>
                </div>
              </div>

              {marked > 0 && (
                <div className="px-5 py-4">
                  <div className="flex flex-wrap gap-1" aria-label={t("portal.recent")}>
                    {c.attendance.slice().reverse().map((a, i) => <span key={i} title={fmtDate(a.date) + " · " + t(("att." + a.status) as Key)} className={cn("size-3.5 rounded-[4px]", DOT[a.status])} />)}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{t("student.attendanceHint")}</p>
                </div>
              )}

              {comments.length > 0 && (
                <div className="border-t px-5 py-4">
                  <h3 className="text-sm font-bold">{t("portal.feedback")}</h3>
                  <ul className="mt-2 grid gap-2">
                    {comments.map((a, i) => (
                      <li key={i} className="rounded-xl bg-muted/70 px-3.5 py-2.5 text-sm">
                        <span className="text-[13px]">«{a.comment}»</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{fmtDate(a.date)} · {a.group}{a.grade ? " · " + t("portal.grade", { n: a.grade }) : ""}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border-t px-5 py-4">
                <h3 className="flex items-center gap-2 text-sm font-bold"><CalendarDays className="size-4" />{t("portal.schedule")}</h3>
                <ul className="mt-2 grid gap-1.5 text-sm">
                  {c.groups.map((g, i) => (
                    <li key={i} className="flex flex-wrap gap-x-2">
                      <span className="font-semibold">{g.days.map((d) => t(DAY[d - 1])).join(" · ")}</span>
                      <span className="num">{g.start}</span>
                      <span className="text-muted-foreground">{[g.teacher, g.room].filter(Boolean).join(", ")}</span>
                    </li>
                  ))}
                </ul>
                {c.upcoming.length > 0 && (
                  <ul className="mt-3 grid gap-1 text-[13px]">
                    {c.upcoming.slice(0, 5).map((l, i) => (
                      <li key={i} className={cn("flex gap-2", l.status === "cancelled" && "text-muted-foreground line-through")}>
                        <span className="num w-12 font-semibold">{fmtDate(l.date)}</span><span className="num w-11">{l.start}</span><span className="truncate">{l.group}{l.room ? " · " + l.room : ""}</span>
                        {l.status === "cancelled" && <span className="no-underline">{t("sched.cancelled")}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {c.payments.length > 0 && (
                <div className="border-t px-5 py-4">
                  <h3 className="text-sm font-bold">{t("portal.payments")}</h3>
                  <ul className="mt-2 grid gap-1 text-[13px]">
                    {c.payments.map((p) => <li key={p.receipt_no} className="flex justify-between"><span className="num text-muted-foreground">{fmtDate(p.date)} · #{p.receipt_no}</span><span className="num font-bold">{formatUZS(p.amount)}</span></li>)}
                  </ul>
                </div>
              )}
            </article>
          );
        })}

        <section className="rounded-[20px] border border-black/[0.06] bg-surface dark:border-white/[0.06] p-5 shadow-soft">
          <h2 className="font-bold">{t("portal.contact")}</h2>
          {data.center.address && <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" />{data.center.address}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {data.center.phone && <a href={"tel:" + data.center.phone} className="tap inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-surface"><Phone className="size-4" />{formatPhone(data.center.phone)}</a>}
            {data.center.telegram && <a href={"https://t.me/" + data.center.telegram.replace(/^@/, "")} className="tap inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold"><MessageCircle className="size-4" />{data.center.telegram.startsWith("@") ? data.center.telegram : "@" + data.center.telegram}</a>}
          </div>
        </section>

        {(tg || data.parent.telegram_opt_in) && (
          <section className="rounded-[20px] border border-black/[0.06] bg-surface dark:border-white/[0.06] p-5 shadow-soft">
            <h2 className="font-bold">{t("portal.tgTitle")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{data.parent.telegram_opt_in ? t("portal.tgOn") : t("portal.tgOffText")}</p>
            <div className="mt-3">
              {data.parent.telegram_opt_in ? <TelegramOff token={token} /> : tg ? <a href={tg} className="tap inline-flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-foreground">{t("portal.tgConnect")}</a> : null}
            </div>
          </section>
        )}
        <p className="text-center text-xs text-muted-foreground">{t("portal.privacy")}</p>
      </main>
    </div>
  );
}
