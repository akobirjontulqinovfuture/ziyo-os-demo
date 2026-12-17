import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { getContext, needOrHome } from "@/server/context";
import { asUser } from "@/lib/db";
import { getT } from "@/i18n/server";
import { PageHeader, Card, Empty, Money, Pill, Initials } from "@/components/kit";
import { can } from "@/lib/permissions";
import { debtors } from "@/server/queries/finance";
import { todayTashkent } from "@/lib/time";
import { formatPhone } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { QuickButton } from "@/components/quick/quick-button";
import { SearchBox } from "@/components/search-box";
import { RowActions } from "@/components/student/row-actions";


const FILTERS = ["all", "debt", "nogroup", "paused"] as const;
type Filter = (typeof FILTERS)[number];

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; page?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, "students.read");
  const { t } = await getT();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const f: Filter = (FILTERS as readonly string[]).includes(sp.f ?? "") ? (sp.f as Filter) : "all";
  const page = Math.max(1, Math.min(200, Number(sp.page) || 1));
  const money = can(ctx.perms, "payments.read");

  const { rows, total, debtMap } = await asUser(ctx.userId, async (db) => {
    const debtList = money ? await debtors(db, ctx.org.id, todayTashkent()) : [];
    const debtMap = new Map(debtList.map((d) => [d.id, d.debt]));
    const digits = q.replace(/\D/g, "");
    const where = [
      "s.org_id = $1",
      "s.archived_at is null",
      "($2 = '' or s.full_name ilike '%' || $2 || '%' or ($3 <> '' and replace(coalesce(s.phone, ''), '+', '') like '%' || $3 || '%'))",
      f === "paused" ? "s.status <> 'active'" : "s.status = 'active'",
      f === "nogroup" ? "not exists (select 1 from enrollments e where e.student_id = s.id and e.active)" : "true",
      f === "debt" ? "s.id = any($4::uuid[])" : "($4::uuid[] is null or true)",
    ].join(" and ");
    const params = [ctx.org.id, q, digits.length >= 3 ? digits : "", f === "debt" ? debtList.map((d) => d.id) : null];
    const [{ n }] = await db<{ n: number }>("select count(*)::int as n from students s where " + where, params);
    const rows = await db<{ id: string; full_name: string; phone: string | null; status: string; groups: string | null; created_at: string }>(
      `select s.id, s.full_name, s.phone, s.status, s.created_at,
              (select string_agg(g.name, ', ' order by g.name) from enrollments e join groups g on g.id = e.group_id where e.student_id = s.id and e.active) as groups
         from students s where ${where} order by s.full_name limit 50 offset ${(page - 1) * 50}`,
      params,
    );
    return { rows, total: n, debtMap };
  });

  const href = (o: { f?: string; page?: number }) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    const ff = o.f ?? f;
    if (ff !== "all") u.set("f", ff);
    if (o.page && o.page > 1) u.set("page", String(o.page));
    const s = u.toString();
    return "/app/students" + (s ? "?" + s : "");
  };

  return (
    <>
      <PageHeader title={t("nav.students")} subtitle={t("students.count", { n: total })} actions={can(ctx.perms, "students.write") ? <QuickButton kind="student" /> : null} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <SearchBox placeholder={t("students.searchPh")} defaultValue={q} />
        <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {FILTERS.filter((x) => x !== "debt" || money).map((x) => (
            <Link key={x} href={href({ f: x })} aria-current={x === f ? "page" : undefined} className={cn("tap h-9 shrink-0 rounded-full border px-3.5 text-[13px] leading-9 font-semibold", x === f ? "border-ink bg-ink text-surface" : "bg-surface text-muted-foreground hover:text-foreground")}>
              {t(("students.f." + x) as "students.f.all")}
            </Link>
          ))}
        </div>
      </div>
      <Card key={f + "|" + q} className="view-in overflow-hidden">
        {rows.length === 0 ? (
          <Empty icon={<GraduationCap />} title={q ? t("students.notFound") : t("students.empty")} text={q ? undefined : t("students.emptySub")} action={!q && can(ctx.perms, "students.write") ? <QuickButton kind="student" /> : undefined} />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_140px_110px] gap-4 border-b px-5 py-3 text-xs font-bold text-muted-foreground uppercase md:grid">
              <span>{t("students.col.name")}</span><span>{t("students.col.groups")}</span><span className="text-right">{money ? t("students.col.debt") : ""}</span><span className="text-right">{t("students.col.status")}</span>
            </div>
            <ul className="divide-y">
              {rows.map((s) => {
                const debt = debtMap.get(s.id) ?? 0;
                return (
                  <li key={s.id} className="trow group relative">
                    <Link href={"/app/student?id=" + s.id} className="tap grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_140px_110px] md:px-5">
                      <span className="flex min-w-0 items-center gap-3">
                        <Initials name={s.full_name} className="transition-transform duration-300 group-hover:scale-110" />
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{s.full_name}</span>
                          <span className="num block truncate text-xs text-muted-foreground">{formatPhone(s.phone) || "—"}</span>
                        </span>
                      </span>
                      <span className="hidden min-w-0 gap-1 overflow-hidden md:flex">{s.groups ? s.groups.split(", ").map((g) => <span key={g} className="truncate rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground/75">{g}</span>) : <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">{t("students.noGroup")}</span>}</span>
                      <span className="text-right text-sm font-bold">{money && debt > 0 ? <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-danger" /><Money value={debt} className="text-danger" /></span> : money ? <span className="font-medium text-muted-foreground">—</span> : null}</span>
                      <span className="hidden text-right transition-opacity duration-200 group-hover:opacity-0 md:block">
                        <Pill tone={s.status === "active" ? "green" : s.status === "paused" ? "amber" : "gray"}>{t(("student.status." + s.status) as "student.status.active")}</Pill>
                      </span>
                    </Link>
                    <RowActions studentId={s.id} phone={s.phone} href={"/app/student?id=" + s.id} />
                  </li>
                );
              })}
            </ul>
            {total > page * 50 && (
              <div className="border-t p-3 text-center">
                <Link href={href({ page: page + 1 })} className="text-sm font-bold text-muted-foreground hover:text-foreground">{t("common.more")}</Link>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}
