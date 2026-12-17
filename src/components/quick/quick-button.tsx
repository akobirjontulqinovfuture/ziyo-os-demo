"use client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import type { QuickAction } from "@/lib/permissions";
import { useQuick, QUICK_META } from "./quick-provider";

export function QuickButton({ kind, preset, variant = "default", label }: { kind: QuickAction; preset?: { studentId?: string; amount?: number; groupId?: string }; variant?: "default" | "outline" | "secondary"; label?: string }) {
  const { t } = useT();
  const { open, allowed } = useQuick();
  if (!allowed.includes(kind)) return null;
  return (
    <Button variant={variant} onClick={() => open(kind, preset)}>
      {kind !== "payment" && <Plus className="size-4" strokeWidth={2.6} />}
      {label ?? t(QUICK_META[kind].label)}
    </Button>
  );
}
