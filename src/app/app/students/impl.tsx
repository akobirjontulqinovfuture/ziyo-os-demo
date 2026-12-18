import Link from "next/link";
import { SlideNav } from "@/components/slide-nav";
import { GraduationCap } from "lucide-react";
import { getContext, needOrHome } from "@/server/context";
import { byId, db } from "@/lib/store";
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

  const d = db();
  const debtList = money ? debtors(d, todayTashkent()) : [];
  const debtMap = new Map(debtList.map((x) => [x.id, x.debt]));
  const digits = q.replace(/\D/g, "");
  const phoneQ = digits.length >= 3 ? digits : "";
  // ilike is case-insensitive; approximate with locale lower-casing.
  const ql = q.toLocaleLowerCase();
  const groupsOf = new Map<string, string[]>();
  for (const e of d.enrollments) {
    if (!e.active) continue;
    const g = byId(d.groups, e.group_id);
    if (!g) continue;
    const l = groupsOf.get(e.student_id);
    if (l) l.push(g.name); else groupsOf.set(e.student_id, [g.name]);
  }
  const matched = d.students.filter((s) => {
    if (s.archived_at) return false;
    if (q !== "" && !(s.full_name.toLocaleLowerCase().includes(ql) || (phoneQ !== "" && (s.phone ?? "").replace(/\+/g, "").includes(phoneQ)))) return false;
    if (f === "paused" ? s.status === "active" : s.status !== "active") return false;
    if (f === "nogroup" && groupsOf.has(s.id)) return false;
    if (f === "debt" && !debtMap.has(s.id)) return false;
    return true;
  });
  const total = matched.length;
  const rows = matched
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .slice((page - 1) * 50, page * 50)
    .map((s) => {
      const gs = groupsOf.get(s.id);
      return { id: s.id, full_name: s.full_name, phone: s.phone, status: s.status as string, groups: gs ? [...gs].sort((a, b) => a.localeCompare(b)).join(", ") : null, created_at: s.created_at };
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
        <SlideNav id="students-filter" as="div" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {FILTERS.filter((x) => x !== "debt" || money).map((x) => (
            <Link key={x} href={href({ f: x })} aria-current={x === f ? "page" : undefined} className={cn("tap h-9 shrink-0 rounded-full border px-3.5 text-[13px] leading-9 font-semibold", x === f ? "border-ink bg-ink text-surface" : "bg-surface text-muted-foreground hover:text-foreground")}>
              {t(("students.f." + x) as "students.f.all")}
            </Link>
          ))}
        </SlideNav>
      </div>
      <Card key={f + "|" + q} className="view-in overflow-hidden">
        {rows.length === 0 ? (
          <Empty icon={<GraduationCap />} title={q ? t("students.notFound") : t("students.empty")} text={q ? undefined : t("students.emptySub")} action={!q && can(ctx.perms, "students.write") ? <QuickButton kind="student" /> : undefined} />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_120px_100px] lg:grid-cols-[minmax(260px,340px)_minmax(200px,260px)_140px_110px_minmax(0,1fr)] gap-4 border-b bg-muted/45 px-5 py-2.5 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase md:grid">
              <span>{t("students.col.name")}</span><span>{t("students.col.groups")}</span><span className="text-right lg:col-start-3 lg:text-left">{money ? t("students.col.debt") : ""}</span><span className="text-right lg:col-start-4 lg:text-left">{t("students.col.status")}</span>
            </div>
            <ul className="divide-y">
              {rows.map((s) => {
                const debt = debtMap.get(s.id) ?? 0;
                return (
                  <li key={s.id} className="trow group relative">
                    <Link href={"/app/student?id=" + s.id} className="tap grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_120px_100px] lg:grid-cols-[minmax(260px,340px)_minmax(200px,260px)_140px_110px_minmax(0,1fr)] md:gap-x-4 md:gap-y-1 md:px-5 md:py-3">
                      <span className="flex min-w-0 items-center gap-3">
                        <Initials name={s.full_name} className="size-10 transition-transform duration-300 group-hover:scale-105 md:size-9" />
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-bold md:text-sm">{s.full_name}</span>
                          <span className="num block truncate text-xs text-muted-foreground">{formatPhone(s.phone) || "—"}</span>
                        </span>
                      </span>
                      <span className="hidden min-w-0 gap-1 overflow-hidden md:flex">{s.groups ? s.groups.split(", ").map((g) => <span key={g} className="truncate rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground/75">{g}</span>) : <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">{t("students.noGroup")}</span>}</span>
                      <span className="text-right text-sm font-bold lg:col-start-3 lg:text-left">{money && debt > 0 ? <span className="inline-flex items-center gap-1.5"><span className="size-1.5 shrink-0 rounded-full bg-danger" /><Money value={debt} className="text-danger" /></span> : money ? <span className="hidden font-medium text-muted-foreground md:inline">—</span> : null}</span>
                      <span className="hidden text-right transition-opacity lg:col-start-4 lg:text-left duration-200 group-hover:opacity-0 md:block">
                        <Pill tone={s.status === "active" ? "green" : s.status === "paused" ? "amber" : "gray"}>{t(("student.status." + s.status) as "student.status.active")}</Pill>
                      </span>
                      {/* Mobile card footer: group chips + status pill */}
                      <span className="col-span-2 flex flex-wrap items-center justify-between gap-1.5 pl-[52px] md:hidden">
                        <span className="flex min-w-0 flex-wrap gap-1">
                          {s.groups ? s.groups.split(", ").map((g) => <span key={g} className="max-w-[210px] truncate rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground/80">{g}</span>) : <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">{t("students.noGroup")}</span>}
                        </span>
                        <Pill tone={s.status === "active" ? "green" : s.status === "paused" ? "amber" : "gray"} className="h-5 px-2 text-[11px]">{t(("student.status." + s.status) as "student.status.active")}</Pill>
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
