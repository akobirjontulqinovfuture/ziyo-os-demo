// Role-based access. The database enforces the same keys through RLS (app.has_perm); this file keeps the UI honest.
export const PERMISSIONS = [
  "students.read",
  "students.write",
  "groups.write",
  "schedule.write",
  "attendance.write",
  "attendance.own",
  "payments.read",
  "payments.write",
  "payments.void",
  "finance.view",
  "expenses.write",
  "payroll.write",
  "leads.write",
  "team.write",
  "settings.write",
  "audit.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type RoleKey = "director" | "admin" | "accountant" | "teacher";

export const ROLE_DEFAULTS: Record<RoleKey, readonly (Permission | "*")[]> = {
  director: ["*"],
  admin: ["students.read", "students.write", "groups.write", "attendance.write", "payments.read", "payments.write", "leads.write", "expenses.write", "schedule.write"],
  accountant: ["students.read", "payments.read", "payments.write", "payments.void", "finance.view", "expenses.write", "payroll.write", "audit.read"],
  teacher: ["attendance.own"],
};

export function can(perms: readonly string[], p: Permission): boolean {
  return perms.includes("*") || perms.includes(p);
}

export function canAny(perms: readonly string[], ps: readonly Permission[]): boolean {
  return ps.some((p) => can(perms, p));
}

export type NavKey = "home" | "students" | "groups" | "finance" | "leads" | "team" | "settings";

/** Which of the 7 sections a member sees. A teacher gets home + groups (their schedule and attendance). */
export function navFor(perms: readonly string[]): NavKey[] {
  const out: NavKey[] = ["home"];
  if (can(perms, "students.read")) out.push("students");
  out.push("groups");
  if (canAny(perms, ["payments.read", "finance.view"])) out.push("finance");
  if (can(perms, "leads.write")) out.push("leads");
  if (can(perms, "team.write") || can(perms, "finance.view")) out.push("team");
  if (can(perms, "settings.write")) out.push("settings");
  return out;
}

export type QuickAction = "student" | "payment" | "group" | "lead" | "expense";
export function quickActionsFor(perms: readonly string[]): QuickAction[] {
  const out: QuickAction[] = [];
  if (can(perms, "students.write")) out.push("student");
  if (can(perms, "payments.write")) out.push("payment");
  if (can(perms, "groups.write")) out.push("group");
  if (can(perms, "leads.write")) out.push("lead");
  if (can(perms, "expenses.write")) out.push("expense");
  return out;
}

/** Staff may only edit permissions of non-director roles, and only with keys from PERMISSIONS. */
export function sanitizeRolePermissions(role: RoleKey, requested: string[]): Permission[] {
  if (role === "director") throw new Error("director_locked");
  const allowed = new Set<string>(PERMISSIONS);
  const money = new Set<string>(["payments.read", "payments.write", "payments.void", "finance.view", "expenses.write", "payroll.write"]);
  return [...new Set(requested)].filter((p): p is Permission => allowed.has(p) && p !== "team.write" && p !== "settings.write" && !(role === "teacher" && money.has(p)));
}
