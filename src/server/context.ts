// Demo context: the browser's demo director in the demo centre. Same shape as the production context.
import { db, byId } from "@/lib/store";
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

export async function getUser() {
  return { id: db().user_id, email: "direktor@ziyo.test" };
}

export async function getContext(): Promise<Ctx> {
  const d = db();
  const m = d.memberships.find((x) => x.user_id === d.user_id && x.status === "active")!;
  const role = byId(d.roles, m.role_id)!;
  const user = byId(d.users, d.user_id);
  return {
    userId: d.user_id,
    email: "direktor@ziyo.test",
    fullName: user?.full_name ?? null,
    org: { id: d.org.id, name: d.org.name, isDemo: d.org.is_demo, onboardingStep: d.org.onboarding_step },
    orgs: [{ id: d.org.id, name: d.org.name }],
    role: role.key,
    perms: role.permissions,
    teacherId: d.teachers.find((t) => t.user_id === d.user_id)?.id ?? null,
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
