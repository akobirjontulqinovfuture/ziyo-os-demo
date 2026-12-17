"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CalendarPlus, Contact, GraduationCap, Receipt, Wallet } from "lucide-react";
import type { QuickAction } from "@/lib/permissions";
import type { Options } from "@/server/options";
import { StudentDialog } from "./student-dialog";
import { PaymentDialog } from "./payment-dialog";
import { GroupDialog } from "./group-dialog";
import { LeadDialog } from "./lead-dialog";
import { ExpenseDialog } from "./expense-dialog";

export const QUICK_META: Record<QuickAction, { label: "quick.student" | "quick.payment" | "quick.group" | "quick.lead" | "quick.expense"; icon: typeof Wallet }> = {
  student: { label: "quick.student", icon: GraduationCap },
  payment: { label: "quick.payment", icon: Wallet },
  group: { label: "quick.group", icon: CalendarPlus },
  lead: { label: "quick.lead", icon: Contact },
  expense: { label: "quick.expense", icon: Receipt },
};

type Preset = { studentId?: string; studentName?: string; amount?: number; groupId?: string };
type Ctx = { open: (k: QuickAction, preset?: Preset) => void; allowed: QuickAction[]; options: Options };
const QuickCtx = createContext<Ctx | null>(null);

export function useQuick() {
  const v = useContext(QuickCtx);
  if (!v) throw new Error("QuickProvider missing");
  return v;
}

export function QuickProvider({ options, allowed, children }: { options: Options; allowed: QuickAction[]; children: React.ReactNode }) {
  const [state, setState] = useState<{ kind: QuickAction | null; preset: Preset; nonce: number }>({ kind: null, preset: {}, nonce: 0 });
  const open = useCallback((kind: QuickAction, preset: Preset = {}) => {
    if (!allowed.includes(kind)) return;
    setState((s) => ({ kind, preset, nonce: s.nonce + 1 }));
  }, [allowed]);
  const close = useCallback(() => setState((s) => ({ ...s, kind: null })), []);
  const value = useMemo(() => ({ open, allowed, options }), [open, allowed, options]);
  const k = state.kind;
  return (
    <QuickCtx.Provider value={value}>
      {children}
      {k === "student" && <StudentDialog key={state.nonce} options={options} preset={state.preset} onClose={close} />}
      {k === "payment" && <PaymentDialog key={state.nonce} preset={state.preset} onClose={close} />}
      {k === "group" && <GroupDialog key={state.nonce} options={options} onClose={close} />}
      {k === "lead" && <LeadDialog key={state.nonce} options={options} onClose={close} />}
      {k === "expense" && <ExpenseDialog key={state.nonce} onClose={close} />}
    </QuickCtx.Provider>
  );
}
