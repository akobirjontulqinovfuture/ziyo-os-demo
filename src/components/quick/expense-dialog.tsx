"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field, MoneyInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { useT } from "@/i18n/client";
import { createExpense, deleteExpense } from "@/server/actions/payments";
import { cn } from "@/lib/utils";
import { todayTashkent } from "@/lib/time";
import { SheetDialog } from "./sheet-dialog";

export const EXPENSE_CATS = ["rent", "salary", "utilities", "marketing", "supplies", "other"] as const;

export function ExpenseDialog({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(createExpense, undefined);
  const [cat, setCat] = useState<string>("rent");
  useEffect(() => {
    if (state?.ok) {
      const id = state.data.id;
      toast.success(t("exp.added"), {
        cancel: { label: t("common.undo"), onClick: async () => { const r = await deleteExpense(id); if (r.ok) router.refresh(); else toast.error(err(r.error)); } },
      });
      onClose();
      router.refresh();
    }
  }, [state, onClose, router, t, err]);
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={t("quick.expense")} onClose={onClose}>
      <form action={action} className="grid gap-4" noValidate>
        {state && !state.ok && state.error !== "invalid" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger" role="alert">{err(state.error)}</p>}
        <div className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-foreground/85">{t("exp.category")}</span>
          <div className="grid grid-cols-3 gap-1.5">
            {EXPENSE_CATS.map((c) => (
              <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={cn("tap h-10 rounded-[10px] border px-2 text-[13px] font-semibold", cat === c ? "border-ink bg-ink text-surface" : "bg-surface hover:border-foreground/25")}>
                {t(("exp.cat." + c) as "exp.cat.rent")}
              </button>
            ))}
          </div>
          <input type="hidden" name="category" value={cat} />
        </div>
        <Field label={t("exp.amount")} error={fe(fields, "amount")}>
          <MoneyInput name="amount" autoFocus />
        </Field>
        <Field label={t("exp.date")} error={fe(fields, "spentOn")}>
          <Input name="spentOn" type="date" defaultValue={todayTashkent()} />
        </Field>
        <Field label={t("exp.note")} hint={t("common.optional")}>
          <Input name="note" maxLength={500} />
        </Field>
        <SubmitButton size="lg" className="mt-1 w-full">{t("exp.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}
