import Link from "next/link";
import { getContext, needOrHome } from "@/server/context";
import { asUser } from "@/lib/db";
import { getT } from "@/i18n/server";
import { getSettings } from "@/server/domain";
import { PageHeader } from "@/components/kit";
import { integrationStatus } from "@/lib/integrations/status";
import { cn } from "@/lib/utils";
import { CenterForm, CoursesPanel, FlowsPanel, ImportPanel, IntegrationsPanel, RoomsPanel, AppearancePanel } from "@/components/settings/settings-client";
import type { Key } from "@/i18n/t";

type Tab = "center" | "courses" | "flows" | "integrations" | "import" | "appearance";
const TABS: Tab[] = ["center", "courses", "flows", "integrations", "import", "appearance"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, "settings.write");
  const { t } = await getT();
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "center";
  const data = await asUser(ctx.userId, async (q) => {
    const settings = await getSettings(q, ctx.org.id);
    const [org] = await q<{ name: string; phone: string | null }>("select name, phone from organizations where id = $1", [ctx.org.id]);
    const courses = await q<{ id: string; name: string; price: number; active: boolean; groups: number }>(
      "select c.id, c.name, c.price, c.active, (select count(*)::int from groups g where g.course_id = c.id and not g.archived) as groups from courses c where c.org_id = $1 order by c.active desc, c.name",
      [ctx.org.id],
    );
    const rooms = await q<{ id: string; name: string; capacity: number; groups: number }>(
      "select r.id, r.name, r.capacity, (select count(*)::int from groups g where g.room_id = r.id and not g.archived) as groups from rooms r where r.org_id = $1 order by r.name",
      [ctx.org.id],
    );
    const [linked] = await q<{ n: number }>("select count(*)::int as n from parents where org_id = $1 and telegram_chat_id is not null and telegram_opt_in", [ctx.org.id]);
    return { settings, org, courses, rooms, linkedParents: linked.n };
  });
  const status = integrationStatus();
  return (
    <>
      <PageHeader title={t("nav.settings")} subtitle={t("set.sub")} />
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0" aria-label={t("nav.settings")}>
          {TABS.map((k) => (
            <Link key={k} href={"?tab=" + k} scroll={false} aria-current={tab === k ? "page" : undefined}
              className={cn("tap shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap", tab === k ? "bg-surface shadow-soft" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {t(("set.tab." + k) as Key)}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          {tab === "center" && <CenterForm org={data.org} settings={data.settings} />}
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
