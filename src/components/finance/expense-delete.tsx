"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { useErrorText } from "@/components/form";
import { deleteExpense } from "@/server/actions/payments";
import { cn } from "@/lib/utils";

export function ExpenseDelete({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  if (!armed)
    return (
      <button type="button" onClick={() => setArmed(true)} aria-label={t("common.delete")} className="tap grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-danger">
        <Trash2 className="size-4" />
      </button>
    );
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => { const r = await deleteExpense(id); if (!r.ok) toast.error(err(r.error)); else { toast(t("fin.expenseDeleted")); router.refresh(); } })}
        className={cn("tap rounded-lg bg-danger px-2.5 py-1 text-xs font-bold text-white", pending && "opacity-60")}>{t("common.delete")}</button>
      <button type="button" onClick={() => setArmed(false)} className="tap rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted">{t("common.cancel")}</button>
    </span>
  );
}
