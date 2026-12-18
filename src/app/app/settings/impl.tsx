import { SlideNav } from "@/components/slide-nav";
import Link from "next/link";
import { getContext, needOrHome } from "@/server/context";
import { db } from "@/lib/store";
import { getT } from "@/i18n/server";
import { getSettings } from "@/server/domain";
import { PageHeader } from "@/components/kit";
import { integrationStatus } from "@/lib/integrations/status";
import { cn } from "@/lib/utils";
import { CenterForm, CenterOverviewAside, CoursesPanel, FlowsPanel, ImportPanel, IntegrationsPanel, RoomsPanel, AppearancePanel } from "@/components/settings/settings-client";
import type { Key } from "@/i18n/t";

type Tab = "center" | "courses" | "flows" | "integrations" | "import" | "appearance";
const TABS: Tab[] = ["center", "courses", "flows", "integrations", "import", "appearance"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, "settings.write");
  const { t } = await getT();
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "center";
  const d = db();
  const settings = getSettings(d);
  const org = { name: d.org.name, phone: d.org.phone };
  const courses = d.courses
    .map((c) => ({ id: c.id, name: c.name, price: c.price, active: c.active, groups: d.groups.filter((g) => g.course_id === c.id && !g.archived).length }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const rooms = d.rooms
    .map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, groups: d.groups.filter((g) => g.room_id === r.id && !g.archived).length }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const linkedParents = d.parents.filter((p) => p.telegram_chat_id !== null && p.telegram_opt_in).length;
  const centerStats = {
    groups: d.groups.filter((g) => !g.archived).length,
    students: d.students.filter((s) => s.archived_at === null && s.status === "active").length,
    teachers: d.teachers.filter((tc) => tc.active).length,
    rooms: d.rooms.length,
    workStart: settings.work_start,
    workEnd: settings.work_end,
  };
  const data = { settings, org, courses, rooms, linkedParents, centerStats };
  const status = integrationStatus();
  return (
    <>
      <PageHeader title={t("nav.settings")} subtitle={t("set.sub")} />
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <SlideNav id="settings-tabs" variant="seg" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0" label={t("nav.settings")}>
          {TABS.map((k) => (
            <Link key={k} href={"?tab=" + k} scroll={false} aria-current={tab === k ? "page" : undefined}
              className={cn("tap shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap", tab === k ? "bg-surface shadow-soft" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <span aria-hidden className={cn("num mr-2 hidden text-[11px] font-extrabold lg:inline", tab === k ? "text-brand-ink" : "text-muted-foreground/50")}>{String(TABS.indexOf(k) + 1).padStart(2, "0")}</span>
              {t(("set.tab." + k) as Key)}
            </Link>
          ))}
        </SlideNav>
        <div className="min-w-0">
          {tab === "center" && (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
              <CenterForm org={data.org} settings={data.settings} />
              <CenterOverviewAside stats={data.centerStats} />
            </div>
          )}
          {tab === "courses" && <div className="grid gap-5"><CoursesPanel courses={data.courses} /><RoomsPanel rooms={data.rooms} /></div>}
          {tab === "flows" && <FlowsPanel flows={data.settings.flows} telegram={status.telegram} />}
          {tab === "integrations" && <IntegrationsPanel status={status} linkedParents={data.linkedParents} />}
          {tab === "import" && <ImportPanel />}
          {tab === "appearance" && <AppearancePanel />}
        </div>
      </div>
    </>
  );
}
