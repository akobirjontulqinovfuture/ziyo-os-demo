"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field, PhoneInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { useT } from "@/i18n/client";
import { createLead } from "@/server/actions/leads";
import { cn } from "@/lib/utils";
import type { Options } from "@/server/options";
import { SheetDialog } from "./sheet-dialog";

export const LEAD_SOURCES = ["instagram", "telegram", "friend", "banner", "walkin", "other"] as const;

export function LeadDialog({ options, onClose }: { options: Options; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(createLead, undefined);
  const [source, setSource] = useState<string>("instagram");
  useEffect(() => {
    if (state?.ok) {
      toast.success(t("lead.added"));
      onClose();
      router.refresh();
    }
  }, [state, onClose, router, t]);
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={t("quick.lead")} onClose={onClose}>
      <form action={action} className="grid gap-4" noValidate>
        {state && !state.ok && state.error !== "invalid" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger" role="alert">{err(state.error)}</p>}
        <Field label={t("lead.name")} error={fe(fields, "fullName")}>
          <Input name="fullName" autoFocus required autoComplete="off" />
        </Field>
        <Field label={t("lead.phone")} error={fe(fields, "phone")}>
          <PhoneInput name="phone" required />
        </Field>
        <Field label={t("lead.course")}>
          <NativeSelect name="courseId" defaultValue="">
            <option value="">—</option>
            {options.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        </Field>
        <div className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-foreground/85">{t("lead.source")}</span>
          <div className="flex flex-wrap gap-1.5">
            {LEAD_SOURCES.map((s) => (
              <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={cn("tap h-9 rounded-lg border px-3 text-[13px] font-semibold", source === s ? "border-ink bg-ink text-surface" : "bg-surface hover:border-foreground/25")}>
                {t(("lead.src." + s) as "lead.src.instagram")}
              </button>
            ))}
          </div>
          <input type="hidden" name="source" value={source} />
        </div>
        <Field label={t("lead.nextContact")} hint={t("common.optional")}>
          <Input name="nextContactAt" type="datetime-local" />
        </Field>
        <SubmitButton size="lg" className="mt-1 w-full">{t("lead.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}
