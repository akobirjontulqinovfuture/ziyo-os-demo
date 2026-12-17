// Demo context: the browser's demo director in the demo centre. Same shape as the production context.
import { getDb, asUser } from "@/lib/db";
import { can, type Permission, type RoleKey } from "@/lib/permissions";

export const ORG_COOKIE = "ziyo_org";

export type Ctx = {
  userId: string;
  email: string | null;
  fullName: string | null;
  org: { id: string; name: string; isDemo: boolean; onboardingStep: number };
  orgs: { id: string; name: string }[];
  role: RoleKey;
  perms: string[];
  teacherId: string | null;
};

type MemberRow = { org_id: string; name: string; is_demo: boolean; onboarding_step: number; key: RoleKey; permissions: string[]; full_name: string | null; teacher_id: string | null };

export async function getUser() {
  const { userId } = await getDb();
  return { id: userId, email: "direktor@ziyo.test" };
}

export async function getContext(): Promise<Ctx> {
  const { userId } = await getDb();
  const rows = await asUser(userId, (q) =>
    q<MemberRow>(
      `select m.org_id, o.name, o.is_demo, o.onboarding_step, r.key, r.permissions, u.full_name,
              (select t.id from teachers t where t.org_id = m.org_id and t.user_id = m.user_id limit 1) as teacher_id
         from memberships m join organizations o on o.id = m.org_id join roles r on r.id = m.role_id join users u on u.id = m.user_id
        where m.user_id = $1 and m.status = 'active' order by m.created_at`,
      [userId],
    ),
  );
  const m = rows[0];
  return {
    userId,
    email: "direktor@ziyo.test",
    fullName: m.full_name,
    org: { id: m.org_id, name: m.name, isDemo: m.is_demo, onboardingStep: m.onboarding_step },
    orgs: rows.map((r) => ({ id: r.org_id, name: r.name })),
    role: m.key,
    perms: m.permissions,
    teacherId: m.teacher_id,
  };
}

export class Forbidden extends Error {
  constructor() {
    super("forbidden");
  }
}

export function need(ctx: Ctx, p: Permission) {
  if (!can(ctx.perms, p)) throw new Forbidden();
}

export function needOrHome(ctx: Ctx, p: Permission | Permission[]) {
  const list = Array.isArray(p) ? p : [p];
  if (!list.some((x) => can(ctx.perms, x))) throw new Forbidden();
}

export async function clientIp(): Promise<string> {
  return "browser";
}

/** Demo: everything happens in this browser, so there is nothing to rate limit. */
export async function rateLimit(_key: string, _max: number, _windowSec: number) {
  return true;
}
