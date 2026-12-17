"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/i18n/client";

export function MonthPicker({ month, label, max }: { month: string; label: string; max: string }) {
  const { t } = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const go = (delta: number) => {
    const d = new Date(month + "-01T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + delta);
    const m = d.toISOString().slice(0, 7);
    const p = new URLSearchParams(sp.toString());
    p.set("m", m);
    router.push("?" + p.toString(), { scroll: false });
  };
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border bg-surface p-1">
      <button type="button" onClick={() => go(-1)} aria-label={t("common.prev")} className="tap grid size-8 place-items-center rounded-lg hover:bg-muted"><ChevronLeft className="size-4" /></button>
      <span className="min-w-28 text-center text-sm font-bold capitalize">{label}</span>
      <button type="button" onClick={() => go(1)} disabled={month >= max} aria-label={t("common.next")} className="tap grid size-8 place-items-center rounded-lg hover:bg-muted disabled:opacity-30"><ChevronRight className="size-4" /></button>
    </div>
  );
}
