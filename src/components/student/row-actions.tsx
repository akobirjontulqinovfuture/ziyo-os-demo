"use client";
// Hover quick actions for a list row: call, take a payment, open. Sits outside the row link (no nested anchors).
import Link from "next/link";
import { ArrowUpRight, Phone, Wallet } from "lucide-react";
import { useQuick } from "@/components/quick/quick-provider";
import { useT } from "@/i18n/client";

export function RowActions({ studentId, phone, href }: { studentId: string; phone: string | null; href: string }) {
  const { open, allowed } = useQuick();
  const { t } = useT();
  const btn = "tap grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground";
  return (
    <div className="row-actions absolute top-1/2 right-3 z-10 hidden -translate-y-1/2 items-center gap-0.5 rounded-full bg-surface p-1 shadow-soft ring-1 ring-black/[0.06] md:flex md:right-4 dark:ring-white/[0.08]">
      {phone && <a href={"tel:" + phone} className={btn} aria-label={phone} title={phone}><Phone className="size-4" /></a>}
      {allowed.includes("payment") && (
        <button type="button" className={btn + " hover:!bg-brand-soft hover:!text-brand-ink"} onClick={() => open("payment", { studentId })} aria-label={t("quick.payment")} title={t("quick.payment")}><Wallet className="size-4" /></button>
      )}
      <Link href={href} className={btn} aria-label={t("nav.students")} tabIndex={-1}><ArrowUpRight className="size-4" /></Link>
    </div>
  );
}
