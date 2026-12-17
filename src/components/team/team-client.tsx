"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, MoneyInput, PhoneInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect, Segmented } from "@/components/native-select";
import { SheetDialog } from "@/components/quick/sheet-dialog";
import { Card, CardHead, Empty, Money } from "@/components/kit";
import { MonthPicker } from "@/components/finance/month-picker";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { formatUZS } from "@/lib/money";
import { PERMISSIONS, type RoleKey } from "@/lib/permissions";
import { calculatePayroll, changeMemberRole, inviteMember, payPayroll, removeMember, saveRolePermissions, saveTeacher, type PayrollLine } from "@/server/actions/team";
import type { Key } from "@/i18n/t";

const ROLES: RoleKey[] = ["director", "admin", "accountant", "teacher"];

function CopyBox({ text }: { text: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border bg-muted/50 p-2 pl-3">
      <code className="min-w-0 flex-1 truncate text-[13px]">{text}</code>
      <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); toast(t("common.copied")); }} className="gap-1.5">
        {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{t("common.copy")}
      </Button>
    </div>
  );
}

export function InviteButton({ teachers }: { teachers: { id: string; name: string }[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-1.5"><UserPlus className="size-4" />{t("team.invite")}</Button>
      {open && <InviteDialog teachers={teachers} onClose={() => setOpen(false)} />}
    </>
  );
}

function InviteDialog({ teachers, onClose }: { teachers: { id: string; name: string }[]; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const fe = useFieldError();
  const [state, action] = useActionState(inviteMember, undefined);
  const [role, setRole] = useState<RoleKey>("teacher");
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (state?.ok) router.refresh();
    else if (state && !state.ok && !state.fields) toast.error(err(state.error));
  }, [state, router, err]);
  const link = typeof window !== "undefined" ? window.location.origin + "/signup?email=" + encodeURIComponent(email) : "";
  if (state?.ok)
    return (
      <SheetDialog title={state.data.status === "added" ? t("team.addedTitle") : t("team.invitedTitle")} onClose={onClose}>
        <div className="grid gap-3 text-sm">
          {state.data.status === "added" ? <p>{t("team.addedText", { email })}</p> : (<><p>{t("team.invitedText", { email })}</p><CopyBox text={link} /></>)}
          <Button size="lg" onClick={onClose}>{t("common.close")}</Button>
        </div>
      </SheetDialog>
    );
  return (
    <SheetDialog title={t("team.invite")} description={t("team.inviteSub")} onClose={onClose}>
      <form action={action} className="grid gap-4">
        <Field label={t("auth.email")} error={fe(state && !state.ok ? state.fields : undefined, "email")}>
          <Input name="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ism@gmail.com" />
        </Field>
        <Field label={t("team.role")}>
          <input type="hidden" name="role" value={role} />
          <Segmented value={role} onChange={setRole} items={ROLES.filter((r) => r !== "director").map((r) => ({ value: r, label: t(("role." + r) as Key) }))} />
        </Field>
        <p className="-mt-2 text-xs text-muted-foreground">{t(("team.roleHint." + role) as Key)}</p>
        {role === "teacher" && teachers.length > 0 && (
          <Field label={t("team.linkTeacher")} hint={t("team.linkTeacherHint")}>
            <NativeSelect name="teacherId" defaultValue={teachers[0]?.id}>
              <option value="">—</option>
              {teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </NativeSelect>
          </Field>
        )}
        <SubmitButton size="lg">{t("team.inviteCta")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}

export function MemberActions({ id, role, self, email }: { id: string; role: RoleKey; self: boolean; email: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  if (self) return <span className="text-sm font-semibold text-muted-foreground">{t(("role." + role) as Key)}</span>;
  return (
    <span className={cn("flex items-center gap-1.5", pending && "opacity-60")}>
      {email && <Button size="sm" variant="ghost" onClick={async () => { await navigator.clipboard.writeText(window.location.origin + "/signup?email=" + encodeURIComponent(email)); toast(t("common.copied")); }} className="gap-1.5"><Copy className="size-3.5" />{t("team.copyLink")}</Button>}
      <NativeSelect aria-label={t("team.role")} value={role} disabled={pending} className="h-9 w-40 text-sm"
        onChange={(e) => start(async () => { const r = await changeMemberRole(id, e.target.value as RoleKey); if (!r.ok) toast.error(err(r.error)); else { toast(t("common.saved")); router.refresh(); } })}>
        {ROLES.map((r) => <option key={r} value={r}>{t(("role." + r) as Key)}</option>)}
      </NativeSelect>
      {armed ? (
        <>
          <Button size="sm" variant="destructive" onClick={() => start(async () => { const r = await removeMember(id); if (!r.ok) toast.error(err(r.error)); else { toast(t("team.removed")); router.refresh(); } })}>{t("team.remove")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setArmed(false)}>{t("common.cancel")}</Button>
        </>
      ) : (
        <button type="button" onClick={() => setArmed(true)} aria-label={t("team.remove")} className="tap grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-danger"><Trash2 className="size-4" /></button>
      )}
    </span>
  );
}

type TeacherEdit = { id: string; name: string; phone: string | null; type: "fixed" | "percent" | "per_lesson"; value: number };
export function TeacherButton({ teacher, variant }: { teacher?: TeacherEdit; variant?: "outline" }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      {teacher ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={t("common.edit")} className="tap grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="size-4" /></button>
      ) : (
        <Button variant={variant ?? "default"} onClick={() => setOpen(true)} className="gap-1.5"><Plus className="size-4" />{t("team.addTeacher")}</Button>
      )}
      {open && <TeacherDialog teacher={teacher} onClose={() => setOpen(false)} />}
    </>
  );
}

function TeacherDialog({ teacher, onClose }: { teacher?: TeacherEdit; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(saveTeacher, undefined);
  const [type, setType] = useState<TeacherEdit["type"]>(teacher?.type ?? "percent");
  useEffect(() => {
    if (state?.ok) { toast.success(t("common.saved")); onClose(); router.refresh(); }
    else if (state && !state.ok && !state.fields) toast.error(err(state.error));
  }, [state, onClose, router, t, err]);
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={teacher ? t("team.editTeacher") : t("team.addTeacher")} onClose={onClose}>
      <form action={action} className="grid gap-4">
        {teacher && <input type="hidden" name="id" value={teacher.id} />}
        <Field label={t("group.teacherName")} error={fe(fields, "fullName")}><Input name="fullName" required defaultValue={teacher?.name} autoFocus placeholder={t("group.teacherNamePh")} /></Field>
        <Field label={t("student.phone")} error={fe(fields, "phone")}><PhoneInput name="phone" defaultValue={teacher?.phone ?? ""} /></Field>
        <Field label={t("team.salaryType")}>
          <input type="hidden" name="salaryType" value={type} />
          <Segmented value={type} onChange={setType} items={[{ value: "percent", label: t("team.salary.percent") }, { value: "fixed", label: t("team.salary.fixed") }, { value: "per_lesson", label: t("team.salary.per_lesson") }]} />
        </Field>
        <Field label={type === "percent" ? t("team.salary.percentLabel") : type === "fixed" ? t("team.salary.fixedLabel") : t("team.salary.perLessonLabel")} hint={t(("team.salary.hint." + type) as Key)} error={fe(fields, "salaryValue")}>
          {type === "percent" ? (
            <Input name="salaryValue" type="number" inputMode="numeric" min={0} max={100} defaultValue={teacher?.type === "percent" ? teacher.value : 40} />
          ) : (
            <MoneyInput key={type} name="salaryValue" defaultValue={teacher && teacher.type === type ? teacher.value : undefined} />
          )}
        </Field>
        <SubmitButton size="lg">{t("common.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}

type PayRow = { id: string; teacher_id: string; name: string; amount: number; basis: { collected?: number; lessonsHeld?: number; type?: string; value?: number }; paid: boolean };
export function PayrollPanel({ month, max, rows }: { month: string; max: string; rows: PayRow[] }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  const [lines, setLines] = useState<PayrollLine[] | null>(null);
  const [seenMonth, setSeenMonth] = useState(month);
  if (seenMonth !== month) { setSeenMonth(month); setLines(null); }
  const view = lines
    ? lines.map((l) => ({ id: l.payrollId ?? l.teacherId, name: l.name, amount: l.amount, basis: { collected: l.collected, lessonsHeld: l.lessonsHeld, type: l.type, value: l.value }, paid: l.paid }))
    : rows.map((r) => ({ id: r.id, name: r.name, amount: r.amount, basis: r.basis, paid: r.paid }));
  const total = view.reduce((a, r) => a + r.amount, 0);
  const unpaid = view.filter((r) => !r.paid).reduce((a, r) => a + r.amount, 0);
  const calc = () => start(async () => { const r = await calculatePayroll(month + "-01"); if (!r.ok) toast.error(err(r.error)); else { setLines(r.data); toast(t("team.payroll.calculated")); } });
  const label = t(("month." + Number(month.slice(5))) as Key) + " " + month.slice(0, 4);
  const basisText = (b: PayRow["basis"]) =>
    b.type === "percent" ? t("team.payroll.basisPercent", { value: b.value ?? 0, collected: formatUZS(b.collected ?? 0) })
      : b.type === "per_lesson" ? t("team.payroll.basisLesson", { n: b.lessonsHeld ?? 0, value: formatUZS(b.value ?? 0) })
      : b.type === "fixed" ? t("team.payroll.basisFixed") : "";
  return (
    <Card>
      <CardHead
        title={t("team.payroll.title")}
        hint={view.length ? t("team.payroll.totals", { total: formatUZS(total), unpaid: formatUZS(unpaid) }) : t("team.payroll.hint")}
        actions={<div className="flex flex-wrap items-center gap-2"><MonthPicker month={month} label={label} max={max} /><Button onClick={calc} disabled={pending}>{view.length ? t("team.payroll.recalc") : t("team.payroll.calc")}</Button></div>}
      />
      {view.length === 0 ? (
        <Empty title={t("team.payroll.empty")} text={t("team.payroll.emptySub")} />
      ) : (
        <ul className="divide-y border-t">
          {view.map((r) => (
            <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_150px_140px] md:px-5">
              <span className="truncate font-bold">{r.name}</span>
              <span className="col-span-2 row-start-2 text-xs text-muted-foreground md:col-span-1 md:row-start-auto md:text-sm">{basisText(r.basis)}</span>
              <Money value={r.amount} className="text-right font-bold" />
              <span className="col-span-2 flex justify-end md:col-span-1">
                {r.paid ? <span className="inline-flex items-center gap-1 text-sm font-bold text-brand-ink"><Check className="size-4" />{t("team.payroll.paid")}</span>
                  : r.amount > 0 && lines === null ? <PayButton id={r.id} />
                  : r.amount > 0 ? <PayButton id={r.id} onDone={() => router.refresh()} /> : <span className="text-sm text-muted-foreground">—</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function PayButton({ id, onDone }: { id: string; onDone?: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => {
      const r = await payPayroll(id);
      if (!r.ok) toast.error(err(r.error));
      else { toast.success(t("team.payroll.paidToast")); onDone?.(); router.refresh(); }
    })}>{t("team.payroll.pay")}</Button>
  );
}

const PERM_GROUPS: { key: string; perms: (typeof PERMISSIONS)[number][] }[] = [
  { key: "students", perms: ["students.read", "students.write"] },
  { key: "schedule", perms: ["groups.write", "schedule.write", "attendance.write", "attendance.own"] },
  { key: "money", perms: ["payments.read", "payments.write", "payments.void", "finance.view", "expenses.write", "payroll.write"] },
  { key: "other", perms: ["leads.write", "audit.read"] },
];

export function RoleMatrix({ roles }: { roles: { key: RoleKey; permissions: string[]; defaults: string[] }[] }) {
  const { t } = useT();
  return (
    <div className="grid gap-5">
      <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">{t("team.rolesNote")}</p>
      <div className="grid gap-5 lg:grid-cols-3">
        {roles.map((r) => <RoleCard key={r.key} role={r} />)}
      </div>
    </div>
  );
}

function RoleCard({ role }: { role: { key: RoleKey; permissions: string[]; defaults: string[] } }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [set, setSet] = useState(new Set(role.permissions));
  const [pending, start] = useTransition();
  const dirty = set.size !== role.permissions.length || role.permissions.some((p) => !set.has(p));
  const toggle = (p: string, on: boolean) => setSet((s) => { const n = new Set(s); if (on) n.add(p); else n.delete(p); return n; });
  return (
    <Card>
      <CardHead title={t(("role." + role.key) as Key)} hint={t(("team.roleHint." + role.key) as Key)} />
      <div className="grid gap-4 px-5 pb-5">
        {PERM_GROUPS.map((g) => (
          <fieldset key={g.key} className="grid gap-2">
            <legend className="mb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">{t(("perm.group." + g.key) as Key)}</legend>
            {g.perms.map((p) => {
              const locked = role.key === "teacher" && g.key === "money";
              return (
                <label key={p} className={cn("flex items-start gap-2.5 text-sm", locked && "opacity-50")}>
                  <Checkbox checked={set.has(p)} disabled={locked} onCheckedChange={(v) => toggle(p, v === true)} className="mt-0.5" />
                  <span>{t(("perm." + p) as Key)}</span>
                </label>
              );
            })}
          </fieldset>
        ))}
        <div className="flex gap-2">
          <Button disabled={!dirty || pending} onClick={() => start(async () => { const r = await saveRolePermissions(role.key, [...set]); if (!r.ok) toast.error(err(r.error)); else { toast.success(t("common.saved")); router.refresh(); } })}>{t("common.save")}</Button>
          <Button variant="ghost" disabled={pending} onClick={() => setSet(new Set(role.defaults))}>{t("team.resetDefaults")}</Button>
        </div>
      </div>
    </Card>
  );
}
