import Link from "next/link";
import { fmtDate } from "@/demo/datefmt";
import { getContext } from "@/server/context";
import { loadHome } from "@/server/queries/home";
import { getT } from "@/i18n/server";
import { PageHeader, Stat } from "@/components/kit";
import { CountUp } from "@/components/motion";
import { CalendarDays, GraduationCap, HandCoins, Wallet } from "lucide-react";
import { TodayPanel } from "@/components/home/today-panel";
import { LessonsToday } from "@/components/home/lessons-today";
import { Drafts } from "@/components/home/drafts";
import { OnboardingResume } from "@/components/home/onboarding-resume";
import { AutoRefresh } from "@/components/auto-refresh";
import { LOCALE_TAG } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { integrationStatus } from "@/lib/integrations/status";


export default async function HomePage() {
  const ctx = await getContext();
  const { t, locale } = await getT();
  const data = await loadHome(ctx);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Tashkent" }).format(new Date()));
  const greet = hour < 11 ? "home.morning" : hour < 18 ? "home.day" : "home.evening";
  const date = fmtDate(locale, new Date(), "long", "Asia/Tashkent");
  const first = (ctx.fullName || "").split(" ")[0];
  const markedLessons = data.lessons.filter((l) => l.enrolled > 0 && l.marked >= l.enrolled).length;
  return (
    <>
      <AutoRefresh />
      <PageHeader
        title={t(greet, { name: first }).replace(/,\s*$/, "")}
        subtitle={<span className="capitalize">{date}</span>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {data.lessons.length > 0 && (
              <Link href="/app/groups?view=day" className="tap inline-flex h-8 items-center gap-2 rounded-full border border-black/[0.07] bg-surface px-3 text-xs font-semibold text-foreground/85 shadow-[0_1px_2px_rgb(17_24_39/0.04)] hover:border-brand/40 dark:border-white/[0.08]">
                <span aria-hidden className="size-1.5 rounded-full bg-brand" />
                <span className="num">{t("home.pulseLessons", { a: markedLessons, b: data.lessons.length })}</span>
              </Link>
            )}
            <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold", data.items.length === 0 ? "bg-brand-soft text-brand-ink" : "bg-warn-soft text-warn")}>
              <span aria-hidden className={cn("size-1.5 rounded-full", data.items.length === 0 ? "bg-brand" : "bg-warn")} />
              {data.items.length === 0 ? t("home.pulseClear") : t("home.pulseTasks", { n: data.items.length })}
            </span>
          </div>
        }
      />
      {data.onboardingStep < 5 && <OnboardingResume step={data.onboardingStep} />}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label={t("kpi.students")} value={<CountUp value={data.kpi.students} />} href="/app/students" icon={<GraduationCap />} spark={data.trend.students} trend />
        {data.kpi.revenue !== null && <Stat label={t("kpi.revenue")} value={<CountUp value={data.kpi.revenue} money />} hint={t("kpi.revenueHint")} tone="brand" variant="hero" href="/app/finance" icon={<Wallet />} spark={data.trend.revenue ?? undefined} />}
        {data.kpi.debt !== null && <Stat label={t("kpi.debt")} value={<CountUp value={data.kpi.debt} money />} hint={t("kpi.debtHint")} tone={data.kpi.debt > 0 ? "danger" : "default"} href="/app/finance?tab=debtors" icon={<HandCoins />} foot={data.debtAging ? <DebtAging buckets={data.debtAging} /> : undefined} />}
        <Stat label={t("kpi.lessonsToday")} value={<CountUp value={data.kpi.lessonsToday} />} href="/app/groups?view=day" icon={<CalendarDays />} spark={data.trend.lessons} sparkHighlight={data.trend.lessonsTodayIndex} />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 md:mt-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <TodayPanel items={data.items} />
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          <LessonsToday lessons={data.lessons} />
          {data.drafts.length > 0 && <Drafts drafts={data.drafts} telegram={integrationStatus().telegram} />}
        </div>
      </div>
    </>
  );
}

/** Stacked bar of outstanding debt by overdue age (≤7, 8–30, >30 days), with debtor counts. */
function DebtAging({ buckets }: { buckets: { n: number; amount: number }[] }) {
  const total = buckets.reduce((a, b) => a + b.amount, 0);
  if (total <= 0) return null;
  const colors = ["bg-warn/45", "bg-warn/75", "bg-danger/80"];
  const labels = ["≤7", "8–30", "30+"];
  return (
    <div className="w-full" aria-hidden>
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full sm:ml-auto">
        {buckets.map((b, i) => b.amount > 0 && <span key={i} className={cn("bar-grow h-full rounded-[2px]", colors[i])} style={{ width: Math.max(6, (b.amount / total) * 100) + "%", animationDelay: i * 90 + "ms" }} />)}
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-x-2 gap-y-1 text-[10px] leading-none font-bold text-muted-foreground max-sm:grid-cols-2">
        {buckets.map((b, i) => <span key={i} className="num whitespace-nowrap"><span className={cn("mr-1 inline-block h-2 w-[3px] rounded-full align-middle", colors[i])} />{labels[i]}<span className="font-semibold text-muted-foreground/70"> kun</span><span className="ml-1 text-foreground/80">{b.n}</span></span>)}
      </div>
    </div>
  );
}
