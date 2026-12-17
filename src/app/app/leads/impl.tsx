import { getContext, needOrHome } from "@/server/context";
import { asUser } from "@/lib/db";
import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/kit";
import { QuickButton } from "@/components/quick/quick-button";
import { loadOptions } from "@/server/options";
import { LeadsBoard, type Lead } from "@/components/leads/leads-board";


const SQL = "select l.id, l.full_name as name, l.phone, l.course_id as \"courseId\", c.name as course, l.source, l.stage, l.position, " +
  "l.next_contact_at as \"nextContactAt\", l.last_contact_at as \"lastContactAt\", l.note, l.lost_reason as \"lostReason\", " +
  "l.student_id as \"studentId\", l.created_at as \"createdAt\" " +
  "from leads l left join courses c on c.id = l.course_id " +
  "where l.org_id = $1 and (l.stage not in ('won', 'lost') or l.updated_at > now() - interval '45 days') " +
  "order by l.position, l.created_at desc limit 500";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ focus?: string; course?: string }> }) {
  const ctx = await getContext();
  needOrHome(ctx, "leads.write");
  const { t } = await getT();
  const sp = await searchParams;
  const [leads, options] = await Promise.all([asUser(ctx.userId, (q) => q<Lead>(SQL, [ctx.org.id])), loadOptions(ctx)]);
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
