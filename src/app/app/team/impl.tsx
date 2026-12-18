import { SlideNav } from "@/components/slide-nav";
import Link from "next/link";
import { getContext, needOrHome } from "@/server/context";
import { byId, db } from "@/lib/store";
import { ArrowUpRight, Check, Lock } from "lucide-react";
import { getT } from "@/i18n/server";
import { Card, CardHead, Empty, Initials, Money, PageHeader, Pill } from "@/components/kit";
import { can, ROLE_DEFAULTS, type RoleKey } from "@/lib/permissions";
import { formatPhone } from "@/lib/validation";
import { todayTashkent } from "@/lib/time";
import { cn } from "@/lib/utils";
import { InviteButton, MemberActions, PayrollPanel, RoleMatrix, TeacherButton } from "@/components/team/team-client";
import type { Key } from "@/i18n/t";

type Tab = "members" | "teachers" | "payroll" | "roles";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string; m?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, ["team.write", "finance.view", "payroll.write"]);
  const { t } = await getT();
  const sp = await searchParams;
  const manage = can(ctx.perms, "team.write");
  const pay = can(ctx.perms, "payroll.write");
  const tabs: Tab[] = [...(manage ? (["members", "teachers"] as Tab[]) : []), ...(pay ? (["payroll"] as Tab[]) : []), ...(manage ? (["roles"] as Tab[]) : [])];
  const tab: Tab = tabs.includes(sp.tab as Tab) ? (sp.tab as Tab) : tabs[0] ?? "payroll";
  const thisMonth = todayTashkent().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") && sp.m! <= thisMonth ? sp.m! : thisMonth;

  const d = db();
  const byName = (a: string, b: string) => a.localeCompare(b);
  const members = tab === "members"
    ? d.memberships
        .flatMap((m) => {
          const role = byId(d.roles, m.role_id);
          if (!role) return [];
          const u = byId(d.users, m.user_id);
          const teacher = m.user_id ? d.teachers.find((x) => x.user_id === m.user_id) : undefined;
          return [{ id: m.id, user_id: m.user_id, name: u?.full_name ?? null, email: u?.email ?? m.invite_email, role: role.key as RoleKey, status: m.status as string, teacher: teacher?.full_name ?? null, invited: m.status === "invited" }];
        })
        .sort((a, b) => Number(a.invited) - Number(b.invited) || byName(a.role, b.role) || (a.name === null ? (b.name === null ? 0 : 1) : b.name === null ? -1 : byName(a.name, b.name)))
        .map(({ invited: _invited, ...m }) => m)
    : [];
  const teachers = d.teachers
    .filter((x) => x.active)
    .sort((a, b) => byName(a.full_name, b.full_name))
    .map((x) => {
      const myGroups = d.groups.filter((g) => g.teacher_id === x.id && !g.archived);
      const studentIds = new Set<string>();
      for (const g of myGroups) for (const e of d.enrollments) if (e.group_id === g.id && e.active) studentIds.add(e.student_id);
      const byDay = [0, 0, 0, 0, 0, 0, 0];
      for (const g of myGroups) for (const day of g.days) if (day >= 1 && day <= 7) byDay[day - 1]++;
      const payRow = d.payroll.find((p) => p.teacher_id === x.id && p.period === thisMonth + "-01");
      return {
        id: x.id, name: x.full_name, phone: x.phone, salary_type: x.salary_type, salary_value: x.salary_value,
        groups: myGroups.length, students: studentIds.size, byDay, weeklyTotal: byDay.reduce((a, b) => a + b, 0),
        estPayroll: payRow?.amount ?? 0, linked: x.user_id !== null,
      };
    });
  const roles = tab === "roles" ? d.roles.map((r) => ({ key: r.key as RoleKey, permissions: r.permissions })) : [];
  const payroll = tab === "payroll"
    ? d.payroll
        .filter((p) => p.period === month + "-01" && byId(d.teachers, p.teacher_id))
        .map((p) => ({ id: p.id, teacher_id: p.teacher_id, name: byId(d.teachers, p.teacher_id)!.full_name, amount: p.amount, basis: p.basis as { collected?: number; lessonsHeld?: number; type?: string; value?: number }, paid: p.paid_at !== null }))
        .sort((a, b) => byName(a.name, b.name))
    : [];
  const data = { members, teachers, roles, payroll };

  return (
    <>
      <PageHeader title={t("nav.team")} subtitle={t("team.sub")} actions={manage ? <div className="flex gap-2"><TeacherButton variant="outline" />{tab === "members" && <InviteButton teachers={data.teachers.filter((x) => !x.linked).map((x) => ({ id: x.id, name: x.name }))} />}</div> : null} />
      <SlideNav id="team-tabs" variant="seg" className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1" label={t("nav.team")}>
        {tabs.map((k) => (
          <Link key={k} href={"?tab=" + k} scroll={false} aria-current={tab === k ? "page" : undefined}
            className={cn("tap rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap", tab === k ? "bg-surface shadow-soft" : "text-muted-foreground hover:text-foreground")}>
            {t(("team.tab." + k) as Key)}
          </Link>
        ))}
      </SlideNav>

      {tab === "members" && manage && (
        <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
          {(["director", "admin", "accountant", "teacher"] as RoleKey[]).map((r) => {
            const n = data.members.filter((m) => m.role === r && m.status !== "invited").length;
            const extra = r === "teacher" ? data.teachers.length : 0;
            return (
              <div key={r} className={cn("rounded-[18px] border p-3.5 sm:p-4", n > 0 ? "border-brand/25 bg-brand-soft/40 dark:bg-brand/10" : "border-black/[0.06] bg-surface dark:border-white/[0.06]")}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-bold">{t(("role." + r) as Key)}</span>
                  <span className={cn("num font-heading text-xl font-extrabold", n > 0 ? "text-brand-ink" : "text-muted-foreground/60")}>{n}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{t(("team.roleHint." + r) as Key)}</p>
                {r === "teacher" && <p className="num mt-2 text-[11px] font-bold text-foreground/75">{t("team.teachers", { n: extra })}</p>}
              </div>
            );
          })}
        </div>
      )}

      {tab === "members" && (
        <Card>
          <CardHead title={t("team.members", { n: data.members.length })} hint={t("team.membersHint")} />
          <ul className="divide-y border-t">
            {data.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
                <Initials name={m.name ?? m.email ?? "?"} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{m.name ?? m.email}{m.user_id === ctx.userId ? " · " + t("team.you") : ""}</span>
                  <span className="block truncate text-xs text-muted-foreground">{m.email}{m.teacher ? " · " + m.teacher : ""}</span>
                </span>
                {m.status === "invited" && <Pill tone="amber">{t("team.invited")}</Pill>}
                <MemberActions id={m.id} role={m.role} self={m.user_id === ctx.userId} email={m.status === "invited" ? m.email : null} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === "members" && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <Card className="overflow-hidden">
            <CardHead
              title={t("team.workload")}
              hint={t("team.workloadHint")}
              actions={
                <Link href="?tab=teachers" scroll={false} className="inline-flex items-center gap-1 text-xs font-bold text-brand-ink hover:underline">
                  {t("team.tab.teachers")}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              }
            />
            {data.teachers.length === 0 ? (
              <Empty title={t("groups.noTeachers")} action={manage ? <TeacherButton /> : undefined} />
            ) : (
              <div className="divide-y border-t">
                {data.teachers.map((tc) => {
                  const maxDay = Math.max(1, ...tc.byDay);
                  const dayKeys: Key[] = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];
                  return (
                    <div key={tc.id} className="p-4 md:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Initials name={tc.name} />
                          <div className="min-w-0">
                            <p className="truncate font-bold">{tc.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {t("team.groupsN", { n: tc.groups })} · {t("team.studentsN", { n: tc.students })} · {tc.salary_type === "percent" ? t("team.salary.percentOf", { n: tc.salary_value }) : <Money value={tc.salary_value} />}
                            </p>
                          </div>
                        </div>
                        {pay && tc.estPayroll > 0 && (
                          <Link href="?tab=payroll" scroll={false} className="tap rounded-xl border border-brand/25 bg-brand-soft/50 px-3 py-1.5 text-right hover:border-brand/50 dark:bg-brand/10">
                            <span className="block text-[10px] font-semibold text-muted-foreground">{t("team.estPayroll")}</span>
                            <Money value={tc.estPayroll} className="text-sm font-extrabold text-brand-ink" />
                          </Link>
                        )}
                      </div>
                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                          <span>{t("team.weeklyLessons", { n: tc.weeklyTotal })}</span>
                          <span className="num">{t("team.studentsN", { n: tc.students })}</span>
                        </div>
                        <div className="grid grid-cols-7 gap-1.5">
                          {tc.byDay.map((n, i) => (
                            <div key={i} className="flex flex-col items-center gap-1.5">
                              <div className="flex h-14 w-full items-end rounded-lg bg-muted/70 p-1">
                                <div
                                  className={cn("bar-grow w-full rounded-[5px]", n > 0 ? "bg-brand" : "bg-transparent")}
                                  style={{ height: n > 0 ? Math.max(18, Math.round((n / maxDay) * 100)) + "%" : "0%", animationDelay: i * 45 + "ms" }}
                                />
                              </div>
                              <span className="num text-[11px] font-extrabold text-foreground/85">{n}</span>
                              <span className="text-[10px] font-semibold text-muted-foreground">{t(dayKeys[i])}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHead
              title={t("team.matrixTitle")}
              hint={t("team.matrixHint")}
              actions={
                manage ? (
                  <Link href="?tab=roles" scroll={false} className="inline-flex items-center gap-1 text-xs font-bold text-brand-ink hover:underline">
                    {t("team.tab.roles")}
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                ) : null
              }
            />
            <div className="overflow-x-auto border-t">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/40 text-[11px] font-bold text-muted-foreground">
                    <th className="py-2.5 pr-2 pl-4 md:pl-5">&nbsp;</th>
                    <th className="px-2 py-2.5 text-center">{t("role.director")}</th>
                    <th className="px-2 py-2.5 text-center">{t("role.admin")}</th>
                    <th className="px-2 py-2.5 text-center">{t("role.accountant")}</th>
                    <th className="py-2.5 pr-4 pl-2 text-center md:pr-5">{t("role.teacher")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {([
                    { k: "team.cap.students" as Key, cells: ["yes", "yes", "no", "own"] },
                    { k: "team.cap.attendance" as Key, cells: ["yes", "yes", "no", "own"] },
                    { k: "team.cap.schedule" as Key, cells: ["yes", "yes", "no", "own"] },
                    { k: "team.cap.payments" as Key, cells: ["yes", "yes", "yes", "no"] },
                    { k: "team.cap.finance" as Key, cells: ["yes", "no", "yes", "no"] },
                  ] as const).map((row) => (
                    <tr key={row.k} className="hover:bg-muted/35">
                      <td className="py-2.5 pr-2 pl-4 font-semibold text-foreground/90 md:pl-5">{t(row.k)}</td>
                      {row.cells.map((c, idx) => (
                        <td key={idx} className={cn("px-2 py-2.5 text-center", idx === 3 && "pr-4 md:pr-5")}>
                          {c === "yes" ? (
                            <span className="mx-auto grid size-6 place-items-center rounded-full bg-brand-soft text-brand-ink" aria-label="yes"><Check className="size-3.5" strokeWidth={2.6} /></span>
                          ) : c === "own" ? (
                            <span className="inline-block rounded-full bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn" title={t("team.cap.own")}>1/1</span>
                          ) : (
                            <span className="mx-auto grid size-6 place-items-center rounded-full bg-muted text-muted-foreground/55" aria-label="no"><Lock className="size-3" /></span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "teachers" && (
        <Card>
          <CardHead title={t("team.teachers", { n: data.teachers.length })} hint={t("team.teachersHint")} />
          {data.teachers.length === 0 ? (
            <Empty title={t("groups.noTeachers")} action={<TeacherButton />} />
          ) : (
            <ul className="divide-y border-t">
              {data.teachers.map((x) => (
                <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,1.4fr)_120px_minmax(0,1fr)_auto] md:px-5">
                  <span className="flex min-w-0 items-center gap-3">
                    <Initials name={x.name} />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{x.name}</span>
                      <span className="num block truncate text-xs text-muted-foreground">{formatPhone(x.phone) || "—"}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold md:hidden">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-foreground/80">{t("team.groupsN", { n: x.groups })}</span>
                        <span className="text-brand-ink">{x.salary_type === "percent" ? t("team.salary.percentOf", { n: x.salary_value }) : x.salary_type === "fixed" ? <Money value={x.salary_value} /> : <Money value={x.salary_value} />}</span>
                      </span>
                    </span>
                  </span>
                  <span className="hidden text-sm text-muted-foreground md:block">{t("team.groupsN", { n: x.groups })}</span>
                  <span className="hidden text-sm font-semibold md:block">
                    {x.salary_type === "percent" ? t("team.salary.percentOf", { n: x.salary_value }) : x.salary_type === "fixed" ? <><Money value={x.salary_value} /> {t("team.perMonth")}</> : <><Money value={x.salary_value} /> {t("team.perLesson")}</>}
                  </span>
                  <span className="flex items-center justify-end gap-2">
                    {x.linked ? <Pill tone="green">{t("team.hasAccount")}</Pill> : null}
                    <TeacherButton teacher={{ id: x.id, name: x.name, phone: x.phone, type: x.salary_type, value: x.salary_value }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "payroll" && <PayrollPanel month={month} max={thisMonth} rows={data.payroll} />}

      {tab === "roles" && (
        <RoleMatrix
          roles={(["admin", "accountant", "teacher"] as RoleKey[]).map((k) => ({ key: k, permissions: data.roles.find((r) => r.key === k)?.permissions ?? [...ROLE_DEFAULTS[k]] as string[], defaults: [...ROLE_DEFAULTS[k]] as string[] }))}
        />
      )}
    </>
  );
}
