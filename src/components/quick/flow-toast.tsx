"use client";
import { toast } from "sonner";
import { Check } from "lucide-react";
import type { T } from "@/i18n/t";
import type { FlowStep } from "@/server/domain";

/** Shows what Ziyo Flow just did, step by step, so nothing happens silently. */
export function flowToast(t: T, title: string, steps: FlowStep[], action?: { label: string; onClick: () => void }) {
  toast.success(title, {
    description: (
      <ul className="mt-1 grid gap-0.5">
        {steps.map((s) => (
          <li key={s} className="flex items-center gap-1.5 text-[13px]"><Check className="size-3.5 text-brand-ink" />{t(("flow.step." + s) as "flow.step.profile")}</li>
        ))}
      </ul>
    ),
    action,
    duration: 7000,
  });
}
