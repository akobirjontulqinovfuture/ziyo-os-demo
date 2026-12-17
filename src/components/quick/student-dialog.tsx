"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Field, PhoneInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { useT } from "@/i18n/client";
import { createStudent } from "@/server/actions/students";
import type { Options } from "@/server/options";
import { SheetDialog } from "./sheet-dialog";
import { flowToast } from "./flow-toast";

export function StudentDialog({ options, preset, onClose }: { options: Options; preset: { groupId?: string }; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(createStudent, undefined);
  const [parentOpen, setParentOpen] = useState(false);
  const forceRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && state.data.id) {
      const id = state.data.id;
      flowToast(t, t("student.added"), state.data.steps, { label: t("student.openProfile"), onClick: () => router.push("/app/student?id=" + id) });
      onClose();
      router.refresh();
    }
  }, [state, onClose, router, t]);

  const dup = state?.ok ? state.data.duplicateOf : undefined;
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={t("quick.student")} description={t("student.addHint")} onClose={onClose}>
      <form ref={formRef} action={action} className="grid gap-4" noValidate>
        <input ref={forceRef} type="hidden" name="force" value="0" />
        {state && !state.ok && state.error !== "invalid" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger" role="alert">{err(state.error)}</p>}
        <Field label={t("student.fullName")} error={fe(fields, "fullName")}>
          <Input name="fullName" autoFocus required autoComplete="off" />
        </Field>
        <Field label={t("student.phone")} error={fe(fields, "phone")}>
          <PhoneInput name="phone" />
        </Field>
        <Field label={t("student.group")} hint={options.groups.length === 0 ? t("student.noGroups") : undefined}>
          <NativeSelect name="groupId" defaultValue={preset.groupId ?? ""}>
            <option value="">{t("student.noGroupYet")}</option>
            {options.groups.map((g) => (
              <option key={g.id} value={g.id} disabled={g.enrolled >= g.capacity}>
                {g.name} · {g.course} · {g.enrolled}/{g.capacity}{g.enrolled >= g.capacity ? " · " + t("group.full") : ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <button type="button" onClick={() => setParentOpen((v) => !v)} aria-expanded={parentOpen} className="flex items-center gap-1.5 justify-self-start text-[13px] font-bold text-muted-foreground hover:text-foreground">
          <ChevronDown className={"size-4 transition-transform duration-200 " + (parentOpen ? "rotate-180" : "")} />
          {t("student.parentToggle")}
        </button>
        {parentOpen && (
          <div className="rise grid gap-4 sm:grid-cols-2">
            <Field label={t("student.parentName")}>
              <Input name="parentName" autoComplete="off" />
            </Field>
            <Field label={t("student.parentPhone")} error={fe(fields, "parentPhone")}>
              <PhoneInput name="parentPhone" />
            </Field>
          </div>
        )}
        {dup && (
          <div className="rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm" role="alert">
            <p className="font-semibold text-warn">{t("student.duplicate", { name: dup.name })}</p>
            <div className="mt-2 flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => { onClose(); router.push("/app/student?id=" + dup.id); }}>{t("student.openProfile")}</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { if (forceRef.current) forceRef.current.value = "1"; formRef.current?.requestSubmit(); }}>{t("student.addAnyway")}</Button>
            </div>
          </div>
        )}
        <SubmitButton size="lg" className="mt-1 w-full">{t("student.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}
