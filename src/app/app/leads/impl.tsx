import { getContext, needOrHome } from "@/server/context";
import { byId, db } from "@/lib/store";
import { todayTashkent } from "@/lib/time";
import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/kit";
import { QuickButton } from "@/components/quick/quick-button";
import { loadOptions } from "@/server/options";
import { LeadsBoard, type Lead } from "@/components/leads/leads-board";


export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ focus?: string; course?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, "leads.write");
  const { t } = await getT();
  const sp = await searchParams;
  const cutoff = new Date(Date.parse(todayTashkent() + "T00:00:00+05:00") - 45 * 86_400_000).toISOString();
  const d = db();
  const leads: Lead[] = d.leads
    .filter((l) => l.stage !== "won" && l.stage !== "lost" ? true : l.updated_at > cutoff)
    .sort((x, y) => (x.position !== y.position ? x.position - y.position : x.created_at < y.created_at ? 1 : x.created_at > y.created_at ? -1 : 0))
    .slice(0, 500)
    .map((l) => ({
      id: l.id, name: l.full_name, phone: l.phone, courseId: l.course_id, course: byId(d.courses, l.course_id)?.name ?? null, source: l.source, stage: l.stage, position: l.position,
      nextContactAt: l.next_contact_at, lastContactAt: l.last_contact_at, note: l.note, lostReason: l.lost_reason, studentId: l.student_id, createdAt: l.created_at,
    }));
  const options = await loadOptions(ctx);
  const iso = (v: string | Date | null) => (v ? new Date(v).toISOString() : null);
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost").length;
  return (
    <>
      <PageHeader title={t("nav.leads")} subtitle={t("leads.sub", { n: open })} actions={<QuickButton kind="lead" />} />
      <LeadsBoard
        leads={leads.map((l) => ({ ...l, nextContactAt: iso(l.nextContactAt), lastContactAt: iso(l.lastContactAt), createdAt: iso(l.createdAt)! }))}
        options={options}
        focus={sp.focus}
        course={sp.course}
        serverNow={requestTime()}
        canConvert={ctx.perms.includes("*") || ctx.perms.includes("students.write")}
      />
    </>
  );
}

/** Request time, read once per server render and handed to the client board. */
function requestTime() { return Date.now(); }
