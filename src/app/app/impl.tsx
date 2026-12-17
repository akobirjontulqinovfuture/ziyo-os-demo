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
import { integrationStatus } from "@/lib/integrations/status";


export default async function HomePage() {
  const ctx = await getContext();
  const { t, locale } = await getT();
  const data = await loadHome(ctx);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Tashkent" }).format(new Date()));
  const greet = hour < 11 ? "home.morning" : hour < 18 ? "home.day" : "home.evening";
  const date = fmtDate(locale, new Date(), "long", "Asia/Tashkent");
  const first = (ctx.fullName || "").split(" ")[0];
  return (
    <>
      <AutoRefresh />
      <PageHeader title={t(greet, { name: first }).replace(/,\s*$/, "")} subtitle={<span className="capitalize">{date}</span>} />
      {data.onboardingStep < 5 && <OnboardingResume step={data.onboardingStep} />}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label={t("kpi.students")} value={<CountUp value={data.kpi.students} />} href="/app/students" icon={<GraduationCap />} spark={data.trend.students} trend />
        {data.kpi.revenue !== null && <Stat label={t("kpi.revenue")} value={<CountUp value={data.kpi.revenue} money />} hint={t("kpi.revenueHint")} tone="brand" href="/app/finance" icon={<Wallet />} spark={data.trend.revenue ?? undefined} />}
        {data.kpi.debt !== null && <Stat label={t("kpi.debt")} value={<CountUp value={data.kpi.debt} money />} hint={t("kpi.debtHint")} tone={data.kpi.debt > 0 ? "danger" : "default"} href="/app/finance?tab=debtors" icon={<HandCoins />} />}
        <Stat label={t("kpi.lessonsToday")} value={<CountUp value={data.kpi.lessonsToday} />} href="/app/groups?view=day" icon={<CalendarDays />} spark={data.trend.lessons} sparkHighlight={data.trend.lessonsTodayIndex} />
      </div>
      <div className="mt-5 grid gap-5 md:mt-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <TodayPanel items={data.items} />
        <div className="grid content-start gap-5">
          <LessonsToday lessons={data.lessons} />
          {data.drafts.length > 0 && <Drafts drafts={data.drafts} telegram={integrationStatus().telegram} />}
        </div>
      </div>
    </>
  );
}
