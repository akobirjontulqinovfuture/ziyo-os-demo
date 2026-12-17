"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Ban, Check, Copy, Link2, LogOut, Pencil, Percent, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, MoneyInput, PhoneInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { Card, CardHead } from "@/components/kit";
import { SheetDialog } from "@/components/quick/sheet-dialog";
import { flowToast } from "@/components/quick/flow-toast";
import { useQuick } from "@/components/quick/quick-provider";
import { useT } from "@/i18n/client";
import { formatPhone } from "@/lib/validation";
import { formatUZS } from "@/lib/money";
import { archiveStudent, enrollStudent, leaveGroup, saveNote, updateStudent } from "@/server/actions/students";
import { setInvoiceDiscount, voidPayment } from "@/server/actions/payments";
import { makePortalLink } from "@/server/actions/settings";

type S = { id: string; fullName: string; phone: string | null; birthDate: string | null; status: string; parentName: string; parentPhone: string };

export function StudentActions({ student }: { student: S }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [edit, setEdit] = useState(false);
  const [, start] = useTransition();
  const archive = () =>
    start(async () => {
      const r = await archiveStudent(student.id);
      if (!r.ok) return void toast.error(err(r.error));
      toast(t("student.archived"), {
        cancel: { label: t("common.undo"), onClick: async () => { await archiveStudent(student.id, true); router.refresh(); } },
        duration: 8000,
      });
      router.push("/app/students");
    });
  return (
    <>
      <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="size-4" />{t("common.edit")}</Button>
      <Button variant="ghost" size="icon" onClick={archive} aria-label={t("student.archive")} title={t("student.archive")}><Archive className="size-4" /></Button>
      {edit && <EditDialog student={student} onClose={() => setEdit(false)} />}
    </>
  );
}

function EditDialog({ student, onClose }: { student: S; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(updateStudent, undefined);
  useEffect(() => {
    if (state?.ok) { toast.success(t("common.saved")); onClose(); router.refresh(); }
  }, [state, onClose, router, t]);
  const f = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={t("student.edit")} onClose={onClose}>
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="id" value={student.id} />
        {state && !state.ok && state.error !== "invalid" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger">{err(state.error)}</p>}
        <Field label={t("student.fullName")} error={fe(f, "fullName")}><Input name="fullName" defaultValue={student.fullName} required /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("student.phone")} error={fe(f, "phone")}><PhoneInput name="phone" defaultValue={formatPhone(student.phone)} /></Field>
          <Field label={t("student.birthDate")}><Input name="birthDate" type="date" defaultValue={student.birthDate ?? ""} /></Field>
        </div>
        <Field label={t("student.statusLabel")}>
          <NativeSelect name="status" defaultValue={student.status}>
            {["active", "paused", "left"].map((s) => <option key={s} value={s}>{t(("student.status." + s) as "student.status.active")}</option>)}
          </NativeSelect>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("student.parentName")}><Input name="parentName" defaultValue={student.parentName} /></Field>
          <Field label={t("student.parentPhone")} error={fe(f, "parentPhone")}><PhoneInput name="parentPhone" defaultValue={formatPhone(student.parentPhone)} /></Field>
        </div>
        <SubmitButton size="lg" className="w-full">{t("common.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}

export function EnrollButton({ studentId }: { studentId: string }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const { options } = useQuick();
  const [open, setOpen] = useState(false);
  const [groupId, setGroupId] = useState("");
  const [discount, setDiscount] = useState(0);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await enrollStudent(studentId, groupId, discount);
      if (!r.ok) return void toast.error(err(r.error));
      flowToast(t, t("student.enrolled"), r.data);
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="size-3.5" />{t("student.addToGroup")}</Button>
      {open && (
        <SheetDialog title={t("student.addToGroup")} onClose={() => setOpen(false)}>
          <div className="grid gap-4">
            <Field label={t("student.group")}>
              <NativeSelect value={groupId} onChange={(e) => setGroupId(e.target.value)} autoFocus>
                <option value="">—</option>
                {options.groups.map((g) => (
                  <option key={g.id} value={g.id} disabled={g.enrolled >= g.capacity}>{g.name} · {formatUZS(g.price)} · {g.enrolled}/{g.capacity}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("student.discountPct")} hint={t("student.discountHint")}>
              <div className="relative">
                <Input type="number" min={0} max={100} value={discount} onChange={(e) => setDiscount(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="pr-9" />
                <Percent className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
              </div>
            </Field>
            <Button size="lg" disabled={!groupId || pending} onClick={submit}>{t("student.enrollCta")}</Button>
          </div>
        </SheetDialog>
      )}
    </>
  );
}

export function LeaveGroupButton({ enrollmentId }: { enrollmentId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (confirm)
    return (
      <div className="flex gap-1">
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => start(async () => { await leaveGroup(enrollmentId); toast(t("student.leftGroup")); router.refresh(); })}>{t("student.leaveConfirm")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>{t("common.cancel")}</Button>
      </div>
    );
  return <Button size="icon-sm" variant="ghost" onClick={() => setConfirm(true)} aria-label={t("student.leave")} title={t("student.leave")}><LogOut className="size-4" /></Button>;
}

export function VoidButton({ paymentId }: { paymentId: string }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="icon-sm" variant="ghost" onClick={() => setOpen(true)} aria-label={t("pay.void")} title={t("pay.void")}><Ban className="size-3.5" /></Button>
      {open && (
        <SheetDialog title={t("pay.void")} description={t("pay.voidHint")} onClose={() => setOpen(false)}>
          <div className="grid gap-4">
            <Field label={t("pay.voidReason")}><Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus maxLength={300} /></Field>
            <Button variant="destructive" size="lg" disabled={reason.trim().length < 3 || pending} onClick={() => start(async () => {
              const r = await voidPayment(paymentId, reason);
              if (!r.ok) return void toast.error(err(r.error));
              toast(t("pay.voidDone")); setOpen(false); router.refresh();
            })}>{t("pay.voidCta")}</Button>
          </div>
        </SheetDialog>
      )}
    </>
  );
}

export function DiscountButton({ invoiceId, current, max }: { invoiceId: string; current: number; max: number }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="icon-sm" variant="ghost" onClick={() => setOpen(true)} aria-label={t("inv.discount")} title={t("inv.discount")}><Percent className="size-3.5" /></Button>
      {open && (
        <SheetDialog title={t("inv.discount")} description={t("inv.discountHint", { max: formatUZS(max) })} onClose={() => setOpen(false)}>
          <div className="grid gap-4">
            <Field label={t("inv.discountAmount")}><MoneyInput name="d" defaultValue={current || undefined} onValue={setValue} autoFocus /></Field>
            <Button size="lg" disabled={pending || value > max} onClick={() => start(async () => {
              const r = await setInvoiceDiscount(invoiceId, value);
              if (!r.ok) return void toast.error(err(r.error));
              toast.success(t("common.saved")); setOpen(false); router.refresh();
            })}>{t("common.save")}</Button>
          </div>
        </SheetDialog>
      )}
    </>
  );
}

export function NotesBox({ studentId, initial, disabled }: { studentId: string; initial: string; disabled?: boolean }) {
  const { t } = useT();
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const last = useRef(initial);
  useEffect(() => {
    if (v === last.current) return;
    setSaved("saving");
    const id = setTimeout(async () => {
      const r = await saveNote(studentId, v);
      if (r.ok) { last.current = v; setSaved("saved"); }
    }, 700);
    return () => clearTimeout(id);
  }, [v, studentId]);
  return (
    <div>
      <Textarea value={v} onChange={(e) => setV(e.target.value)} rows={5} maxLength={4000} disabled={disabled} placeholder={t("student.notesPh")} />
      <div className="mt-1.5 h-4 text-right text-[11px] text-muted-foreground" aria-live="polite">
        {saved === "saving" ? t("common.saving") : saved === "saved" ? <span className="inline-flex items-center gap-1"><Check className="size-3" />{t("common.saved")}</span> : null}
      </div>
    </div>
  );
}

export function ParentCard({ parent, canWrite, telegram }: { parent: { id: string; full_name: string | null; phone: string; telegram_opt_in: boolean; has_portal: boolean } | null; canWrite: boolean; telegram: boolean }) {
  const { t } = useT();
  const err = useErrorText();
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHead title={t("student.parent")} />
      <div className="px-5 pb-5">
        {!parent ? (
          <p className="text-sm text-muted-foreground">{t("student.noParent")}</p>
        ) : (
          <div className="grid gap-3">
            <div>
              <div className="font-bold">{parent.full_name || t("student.parent")}</div>
              <a href={"tel:" + parent.phone} className="num text-sm text-muted-foreground hover:text-foreground">{formatPhone(parent.phone)}</a>
            </div>
            <div className="flex items-center gap-2 text-[13px]">
              <Send className="size-3.5 text-muted-foreground" />
              {!telegram ? <span className="text-muted-foreground">{t("parent.tgOff")}</span> : parent.telegram_opt_in ? <span className="font-semibold text-brand-ink">{t("parent.tgOn")}</span> : <span className="text-muted-foreground">{t("parent.tgNotYet")}</span>}
            </div>
            {canWrite && (
              url ? (
                <div className="rounded-xl border bg-muted/50 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">{t("parent.linkReady")}</p>
                  <p className="mt-1 truncate font-mono text-xs">{url}</p>
                  <Button size="sm" className="mt-2" onClick={() => { navigator.clipboard.writeText(url); toast(t("common.copied")); }}><Copy className="size-3.5" />{t("common.copy")}</Button>
                </div>
              ) : (
                <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await makePortalLink(parent.id); if (r.ok) setUrl(r.data.url); else toast.error(err(r.error)); })}>
                  <Link2 className="size-4" />{parent.has_portal ? t("parent.newLink") : t("parent.makeLink")}
                </Button>
              )
            )}
            {parent.has_portal && !url && <p className="text-[11px] text-muted-foreground">{t("parent.linkNote")}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
