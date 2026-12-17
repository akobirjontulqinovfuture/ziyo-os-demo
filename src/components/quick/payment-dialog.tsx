"use client";
import { BASE_PATH } from "@/demo/base";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field, MoneyInput, SubmitButton, useErrorText } from "@/components/form";
import { Segmented } from "@/components/native-select";
import { useT } from "@/i18n/client";
import { formatUZS } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { findStudents, type StudentHit } from "@/server/actions/students";
import { recordPayment, voidPayment } from "@/server/actions/payments";
import { cn } from "@/lib/utils";
import { SheetDialog } from "./sheet-dialog";

export function PaymentDialog({ preset, onClose }: { preset: { studentId?: string; amount?: number }; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const idem = useMemo(() => crypto.randomUUID(), []);
  const [student, setStudent] = useState<StudentHit | null>(null);
  const [query, setQuery] = useState("");
  const [rawHits, setHits] = useState<StudentHit[]>([]);
  const hits = student || query.trim().length < 2 ? [] : rawHits;
  const [searching, startSearch] = useTransition();
  const [amount, setAmount] = useState(preset.amount ?? 0);
  const [amountKey, setAmountKey] = useState(0);
  const [method, setMethod] = useState<"cash" | "card" | "transfer">("cash");
  const [state, action] = useActionState(recordPayment, undefined);
  const amountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (preset.studentId) {
      findStudents("", preset.studentId).then((r) => {
        if (r[0]) {
          setStudent(r[0]);
          if (!preset.amount && r[0].debt > 0) { setAmount(r[0].debt); setAmountKey((k) => k + 1); }
        }
      });
    }
  }, [preset.studentId, preset.amount]);

  useEffect(() => {
    if (student || query.trim().length < 2) return;
    const id = setTimeout(() => startSearch(async () => setHits(await findStudents(query))), 180);
    return () => clearTimeout(id);
  }, [query, student]);

  useEffect(() => {
    if (state?.ok) {
      const p = state.data;
      toast.success(t("pay.done", { amount: formatUZS(p.amount), no: p.receiptNo }), {
        description: p.duplicate ? t("pay.duplicate") : undefined,
        action: { label: t("pay.receipt"), onClick: () => window.open(BASE_PATH + "/receipt/?id=" + p.id, "_blank", "noopener") },
        cancel: p.duplicate ? undefined : {
          label: t("common.undo"),
          onClick: async () => {
            const r = await voidPayment(p.id, "undo");
            if (r.ok) { toast(t("pay.undone")); router.refresh(); } else toast.error(err(r.error));
          },
        },
        duration: 9000,
      });
      onClose();
      router.refresh();
    }
  }, [state, onClose, router, t, err]);

  const pick = (s: StudentHit) => {
    setStudent(s);
    setHits([]);
    if (s.debt > 0) { setAmount(s.debt); setAmountKey((k) => k + 1); }
    setTimeout(() => amountRef.current?.querySelector("input")?.focus(), 30);
  };

  return (
    <SheetDialog title={t("quick.payment")} onClose={onClose}>
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="idempotencyKey" value={idem} />
        <input type="hidden" name="studentId" value={student?.id ?? ""} />
        <input type="hidden" name="method" value={method} />
        {state && !state.ok && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger" role="alert">{state.error === "invalid" ? t("pay.checkFields") : err(state.error)}</p>}

        <Field label={t("pay.student")}>
          {student ? (
            <div className="flex items-center gap-3 rounded-[10px] border bg-muted/50 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{student.name}</div>
                <div className="truncate text-xs text-muted-foreground">{[formatPhone(student.phone), student.groups].filter(Boolean).join(" · ")}</div>
              </div>
              <div className={cn("num text-right text-sm font-bold", student.debt > 0 ? "text-danger" : "text-brand-ink")}>
                {student.debt > 0 ? t("pay.owes", { amount: formatUZS(student.debt) }) : t("pay.noDebt")}
              </div>
              {!preset.studentId && (
                <button type="button" onClick={() => setStudent(null)} className="tap grid size-8 place-items-center rounded-lg hover:bg-muted" aria-label={t("common.change")}><X className="size-4" /></button>
              )}
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} autoFocus placeholder={t("pay.searchPh")} className="pl-9" role="combobox" aria-expanded={hits.length > 0} aria-controls="pay-hits" />
              {(hits.length > 0 || (searching && query.length > 1)) && (
                <ul id="pay-hits" role="listbox" className="absolute inset-x-0 top-11 z-20 max-h-64 overflow-auto rounded-xl border bg-popover p-1 shadow-lift">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button type="button" role="option" aria-selected="false" onClick={() => pick(h)} className="tap flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-muted focus-visible:bg-muted">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{h.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{[formatPhone(h.phone), h.groups].filter(Boolean).join(" · ")}</span>
                        </span>
                        {h.debt > 0 && <span className="num text-xs font-bold text-danger">{formatUZS(h.debt)}</span>}
                      </button>
                    </li>
                  ))}
                  {searching && hits.length === 0 && <li className="px-3 py-2.5 text-sm text-muted-foreground">{t("common.searching")}</li>}
                </ul>
              )}
            </div>
          )}
        </Field>

        <div ref={amountRef}>
          <Field label={t("pay.amount")}>
            <MoneyInput key={amountKey} name="amount" defaultValue={amount || undefined} onValue={setAmount} />
          </Field>
          {student && student.debt > 0 && amount > student.debt && (
            <p className="mt-1.5 text-xs font-medium text-warn">{t("pay.advance", { amount: formatUZS(amount - student.debt) })}</p>
          )}
          {student && student.debt > 0 && amount > 0 && amount < student.debt && (
            <p className="mt-1.5 text-xs font-medium text-muted-foreground">{t("pay.partial", { left: formatUZS(student.debt - amount) })}</p>
          )}
        </div>

        <Field label={t("pay.method")}>
          <Segmented value={method} onChange={setMethod} items={[{ value: "cash", label: t("pay.cash") }, { value: "card", label: t("pay.card") }, { value: "transfer", label: t("pay.transfer") }]} />
        </Field>
        <Field label={t("pay.note")} hint={t("common.optional")}>
          <Input name="note" maxLength={500} autoComplete="off" />
        </Field>
        <SubmitButton size="lg" className="mt-1 w-full">
          {amount > 0 ? t("pay.confirm", { amount: formatUZS(amount) }) : t("pay.confirmEmpty")}
        </SubmitButton>
      </form>
    </SheetDialog>
  );
}
