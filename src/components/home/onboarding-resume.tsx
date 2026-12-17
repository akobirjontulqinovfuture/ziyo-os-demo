import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/i18n/client";

export function OnboardingResume({ step }: { step: number }) {
  const { t } = useT();
  return (
    <Link href="/onboarding" className="tap mb-5 flex items-center gap-4 rounded-2xl border border-brand/30 bg-brand-soft px-5 py-4 hover:border-brand/60">
      <div className="num grid size-10 shrink-0 place-items-center rounded-xl bg-surface font-heading text-sm font-extrabold">{step - 1}/4</div>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t("onb.resumeTitle")}</p>
        <p className="text-[13px] text-muted-foreground">{t(("onb.s" + Math.min(4, step)) as "onb.s1")}</p>
      </div>
      <ArrowRight className="size-5 text-brand-ink" />
    </Link>
  );
}
