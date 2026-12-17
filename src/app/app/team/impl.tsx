import Link from "next/link";
import { getContext, needOrHome } from "@/server/context";
import { asUser } from "@/lib/db";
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

  const data = await asUser(ctx.userId, async (q) => {
    const members = tab === "members"
      ? await q<{ id: string; user_id: string | null; name: string | null; email: string | null; role: RoleKey; status: string; teacher: string | null }>(
          "select m.id, m.user_id, u.full_name as name, coalesce(u.email, m.invite_email) as email, r.key as role, m.status, t.full_name as teacher " +
            "from memberships m join roles r on r.id = m.role_id left join users u on u.id = m.user_id left join teachers t on t.id = coalesce(m.teacher_link, (select id from teachers where user_id = m.user_id and org_id = m.org_id limit 1)) " +
            "where m.org_id = $1 order by (m.status = 'invited'), r.key, u.full_name",
          [ctx.org.id],
        )
      : [];
    const teachers = await q<{ id: string; name: string; phone: string | null; salary_type: "fixed" | "percent" | "per_lesson"; salary_value: number; groups: number; linked: boolean }>(
      "select t.id, t.full_name as name, t.phone, t.salary_type, t.salary_value, (select count(*)::int from groups g where g.teacher_id = t.id and not g.archived) as groups, t.user_id is not null as linked " +
        "from teachers t where t.org_id = $1 and t.active order by t.full_name",
      [ctx.org.id],
    );
    const roles = tab === "roles" ? await q<{ key: RoleKey; permissions: string[] }>("select key, permissions from roles where org_id = $1", [ctx.org.id]) : [];
    const payroll = tab === "payroll"
      ? await q<{ id: string; teacher_id: string; name: string; amount: number; basis: { collected?: number; lessonsHeld?: number; type?: string; value?: number }; paid: boolean }>(
          "select p.id, p.teacher_id, t.full_name as name, p.amount, p.basis, p.paid_at is not null as paid from payroll p join teachers t on t.id = p.teacher_id where p.org_id = $1 and p.period = $2::date order by t.full_name",
          [ctx.org.id, month + "-01"],
        )
      : [];
    return { members, teachers, roles, payroll };
  });

  return (
    <>
      <PageHeader title={t("nav.team")} subtitle={t("team.sub")} actions={manage ? <div className="flex gap-2"><TeacherButton variant="outline" />{tab === "members" && <InviteButton teachers={data.teachers.filter((x) => !x.linked).map((x) => ({ id: x.id, name: x.name }))} />}</div> : null} />
      <nav className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1" aria-label={t("nav.team")}>
        {tabs.map((k) => (
          <Link key={k} href={"?tab=" + k} scroll={false} aria-current={tab === k ? "page" : undefined}
            className={cn("tap rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap", tab === k ? "bg-surface shadow-soft" : "text-muted-foreground hover:text-foreground")}>
            {t(("team.tab." + k) as Key)}
          </Link>
        ))}
      </nav>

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
