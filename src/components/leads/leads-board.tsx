"use client";
import { useEffect, useMemo, useState, useTransition, useActionState } from "react";
import { useRouter } from "next/navigation";
import { SlideNav } from "@/components/slide-nav";
import Link from "next/link";
import { toast } from "sonner";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ArrowRight, Clock3, ChevronLeft, ChevronRight, Phone, UserCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, SubmitButton, useErrorText } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { SheetDialog } from "@/components/quick/sheet-dialog";
import { flowToast } from "@/components/quick/flow-toast";
import { useQuick } from "@/components/quick/quick-provider";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/validation";
import { convertLead, moveLead, updateLead } from "@/server/actions/leads";
import type { Options } from "@/server/options";
import type { Key, T } from "@/i18n/t";

export type Stage = "new" | "contacted" | "trial" | "won" | "lost";
export type Lead = {
  id: string; name: string; phone: string; courseId: string | null; course: string | null; source: string | null; stage: Stage; position: number;
  nextContactAt: string | null; lastContactAt: string | null; note: string | null; lostReason: string | null; studentId: string | null; createdAt: string;
};
const STAGES: Stage[] = ["new", "contacted", "trial", "won", "lost"];
const DOT: Record<Stage, string> = { new: "bg-info", contacted: "bg-warn", trial: "bg-violet-500", won: "bg-brand", lost: "bg-muted-foreground" };
// Restrained per-stage identity: a 3px top rule, a tinted count badge and a lane wash. Same hues as the stage dots.
const RULE: Record<Stage, string> = { new: "bg-info/70", contacted: "bg-warn/70", trial: "bg-violet-500/70", won: "bg-brand", lost: "bg-muted-foreground/50" };
const BADGE: Record<Stage, string> = { new: "bg-info-soft text-info", contacted: "bg-warn-soft text-warn", trial: "bg-violet-500/10 text-violet-600 dark:text-violet-300", won: "bg-brand-soft text-brand-ink", lost: "bg-muted text-muted-foreground" };
const LANE: Record<Stage, string> = { new: "bg-info/[0.045]", contacted: "bg-warn/[0.05]", trial: "bg-violet-500/[0.045]", won: "bg-brand/[0.06]", lost: "bg-muted/70" };

function contactState(l: Lead, now: number): "overdue" | "soon" | null {
  if (l.stage === "won" || l.stage === "lost") return null;
  if (l.nextContactAt) {
    const d = Date.parse(l.nextContactAt) - now;
    return d <= 0 ? "overdue" : d < 3 * 3600_000 ? "soon" : null;
  }
  return l.stage === "new" && now - Date.parse(l.createdAt) > 24 * 3600_000 ? "overdue" : null;
}

export function LeadsBoard({ leads: initial, options, focus, course, canConvert, serverNow }: { leads: Lead[]; options: Options; focus?: string; course?: string; canConvert: boolean; serverNow: number }) {
  const { t } = useT();
  const router = useRouter();
  const { open: openQuick } = useQuick();
  const err = useErrorText();
  const [leads, setLeads] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setLeads(initial); } // server data refreshed
  const [dragId, setDragId] = useState<string | null>(null);
  const [mobileStage, setMobileStage] = useState<Stage>("new");
  const [convert, setConvert] = useState<Lead | null>(null);
  const [lost, setLost] = useState<Lead | null>(null);
  const [open, setOpen] = useState<Lead | null>(null);
  const [courseFilter, setCourseFilter] = useState(course ?? "");
  const [now, setNow] = useState(serverNow); // same value on server and client, so hydration matches
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(i); }, []);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));

  useEffect(() => {
    if (!focus) return;
    document.getElementById("lead-" + focus)?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
  }, [focus]);

  const visible = useMemo(() => leads.filter((l) => !courseFilter || l.courseId === courseFilter), [leads, courseFilter]);
  const byStage = useMemo(() => {
    const m: Record<Stage, Lead[]> = { new: [], contacted: [], trial: [], won: [], lost: [] };
    for (const l of visible) m[l.stage].push(l);
    for (const s of STAGES) m[s].sort((a, b) => a.position - b.position || b.createdAt.localeCompare(a.createdAt));
    return m;
  }, [visible]);

  const undoMove = (id: string, from: string, position: number) => async () => { await moveLead(id, from as Stage, position); router.refresh(); };

  const move = async (lead: Lead, to: Stage) => {
    if (lead.stage === to) return;
    if (lead.stage === "won") { toast.error(err("lead_converted")); return; }
    if (to === "won") { if (canConvert) setConvert(lead); else toast.error(err("forbidden")); return; }
    if (to === "lost") { setLost(lead); return; }
    const position = (byStage[to].at(-1)?.position ?? 0) + 1;
    const before = leads;
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, stage: to, position } : l)));
    const r = await moveLead(lead.id, to, position);
    if (!r.ok) { setLeads(before); toast.error(err(r.error)); return; }
    toast(t("leads.moved", { name: lead.name, stage: t(("leads.stage." + to) as Key) }), { cancel: { label: t("common.undo"), onClick: undoMove(lead.id, r.data.from, r.data.position) } });
    router.refresh();
  };

  const markLost = async (lead: Lead, reason: string) => {
    setLost(null);
    const fd = new FormData();
    fd.set("id", lead.id); fd.set("lostReason", reason); fd.set("note", lead.note ?? ""); fd.set("courseId", lead.courseId ?? ""); fd.set("nextContactAt", "");
    const u = await updateLead(undefined, fd);
    if (!u.ok) { toast.error(err(u.error)); return; }
    const r = await moveLead(lead.id, "lost", (byStage.lost.at(-1)?.position ?? 0) + 1);
    if (!r.ok) { toast.error(err(r.error)); return; }
    toast(t("leads.moved", { name: lead.name, stage: t("leads.stage.lost") }), { cancel: { label: t("common.undo"), onClick: undoMove(lead.id, r.data.from, r.data.position) } });
    router.refresh();
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragId(null);
    const lead = leads.find((l) => l.id === e.active.id);
    const to = e.over?.id as Stage | undefined;
    if (lead && to) void move(lead, to);
  };
  const dragging = leads.find((l) => l.id === dragId);

  return (
    <div>
      {options.courses.length > 0 && (
        <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label={t("lead.course")}>
          <Chip on={!courseFilter} onClick={() => setCourseFilter("")}>{t("common.all")}</Chip>
          {options.courses.map((c) => <Chip key={c.id} on={courseFilter === c.id} onClick={() => setCourseFilter(c.id)}>{c.name}</Chip>)}
        </div>
      )}
      {/* Mobile stage selector pills: native 360px experience, one crisp column at a time */}
      <SlideNav id="leads-stages" as="div" role="tablist" label={t("nav.leads")} className="scrollbar-none -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:hidden">
        {STAGES.map((s) => {
          const on = mobileStage === s;
          return (
            <button key={s} type="button" role="tab" aria-selected={on} onClick={() => setMobileStage(s)} className={cn("tap inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-bold", on ? "border-ink bg-ink text-surface" : "bg-surface text-muted-foreground")}>
              <span className={cn("size-2 rounded-full", DOT[s])} aria-hidden />
              <span>{t(("leads.stage." + s) as Key)}</span>
              <span className={cn("num rounded-full px-1.5 py-0.5 text-[11px]", on ? "bg-surface/20 text-surface" : "bg-muted text-foreground")}>{byStage[s].length}</span>
            </button>
          );
        })}
      </SlideNav>
      <DndContext sensors={sensors} onDragStart={(e) => setDragId(String(e.active.id))} onDragCancel={() => setDragId(null)} onDragEnd={onDragEnd}>
        <div className="grid gap-3 pb-4 lg:grid-cols-5">
          {STAGES.map((s) => (
            <Column key={s} stage={s} count={byStage[s].length} hiddenMobile={mobileStage !== s} onAdd={() => openQuick("lead")}>
              {byStage[s].length === 0 ? (
                <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-foreground/12 px-3 py-8 text-center lg:min-h-[200px]">
                  <div>
                    <span aria-hidden className={cn("mx-auto mb-2 grid size-9 place-items-center rounded-full", BADGE[s])}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M8 10h8M8 14h5" /></svg>
                    </span>
                    <p className="text-xs font-semibold text-muted-foreground">{t(("leads.empty." + s) as Key)}</p>
                  </div>
                </div>
              ) : (
                byStage[s].map((l) => <LeadCard key={l.id} lead={l} now={now} focused={focus === l.id} onOpen={() => setOpen(l)} onMove={(to) => move(l, to)} />)
              )}
            </Column>
          ))}
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(.2,.8,.2,1)" }}>
          {dragging ? <CardBody lead={dragging} now={now} lifted /> : null}
        </DragOverlay>
      </DndContext>
      <p className="mt-1 hidden text-xs text-muted-foreground lg:block">{t("leads.hint")}</p>

      {convert && <ConvertDialog lead={convert} options={options} onClose={() => setConvert(null)} />}
      {lost && <LostDialog lead={lost} onClose={() => setLost(null)} onDone={(reason) => markLost(lost, reason)} />}
      {open && (
        <LeadSheet lead={open} options={options} canConvert={canConvert} onClose={() => setOpen(null)}
          onConvert={() => { const l = open; setOpen(null); setConvert(l); }}
          onLost={() => { const l = open; setOpen(null); setLost(l); }} />
      )}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={cn("tap shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold", on ? "border-ink bg-ink text-surface" : "bg-surface hover:border-foreground/30")}>{children}</button>;
}

function Column({ stage, count, hiddenMobile, onAdd, children }: { stage: Stage; count: number; hiddenMobile?: boolean; onAdd: () => void; children: React.ReactNode }) {
  const { t } = useT();
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const movable = stage !== "won";
  return (
    <section ref={setNodeRef} aria-label={t(("leads.stage." + stage) as Key)} className={cn("relative flex flex-col overflow-hidden rounded-[18px] border border-black/[0.05] p-2 pt-3 transition-colors duration-150 lg:min-h-[520px] dark:border-white/[0.06]", LANE[stage], hiddenMobile && "hidden lg:flex", isOver && "bg-brand-soft ring-2 ring-brand/40")}>
      <span aria-hidden className={cn("absolute inset-x-4 top-0 h-[3px] rounded-b-full", RULE[stage])} />
      <header className="flex items-center gap-2 px-1.5 pt-1 pb-2.5">
        <span className={cn("size-2 rounded-full", DOT[stage])} aria-hidden />
        <h2 className="text-[13px] font-extrabold tracking-[-0.01em]">{t(("leads.stage." + stage) as Key)}</h2>
        <span className={cn("num ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-extrabold", BADGE[stage])}>{count}</span>
      </header>
      <div className="grid gap-2">{children}</div>
      {count > 0 && movable && (
        <button type="button" onClick={onAdd} className="tap group/add mt-2 hidden min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-foreground/20 bg-surface/40 px-2 py-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-brand/60 hover:bg-brand-soft/45 hover:text-brand-ink lg:flex">
          <span className="grid size-7 place-items-center rounded-full bg-surface text-foreground/75 shadow-[0_1px_2px_rgb(17_24_39/0.06)] ring-1 ring-black/[0.08] transition-transform duration-200 group-hover/add:scale-110 group-hover/add:bg-brand group-hover/add:text-brand-foreground dark:ring-white/[0.1]">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <span className="text-[11px]">{t("leads.addInStage")}</span>
        </button>
      )}
      {count > 0 && !movable && <div aria-hidden className="hidden flex-1 lg:block" />}
    </section>
  );
}

function LeadCard({ lead, now, focused, onOpen, onMove }: { lead: Lead; now: number; focused: boolean; onOpen: () => void; onMove: (to: Stage) => void }) {
  const { t } = useT();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: lead.stage === "won" });
  const i = STAGES.indexOf(lead.stage);
  const prev = i > 0 && lead.stage !== "won" && lead.stage !== "lost" ? STAGES[i - 1] : lead.stage === "lost" ? "contacted" : null;
  const next = i < 3 ? STAGES[i + 1] : null;
  return (
    <div id={"lead-" + lead.id} ref={setNodeRef} className={cn("group relative", isDragging && "opacity-30")}>
      <div {...listeners} {...attributes} role="button" tabIndex={0} aria-roledescription={t("leads.draggable")} onClick={onOpen}
        onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
        className={cn("cursor-grab touch-manipulation rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing", focused && "ring-2 ring-brand")}>
        <CardBody lead={lead} now={now} />
      </div>
      {(prev || next) && (
        <div className="absolute top-2 right-2 flex gap-0.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          {prev && <button type="button" onClick={() => onMove(prev)} aria-label={t("leads.moveTo", { stage: t(("leads.stage." + prev) as Key) })} className="tap grid size-7 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-foreground"><ChevronLeft className="size-4" /></button>}
          {next && <button type="button" onClick={() => onMove(next)} aria-label={t("leads.moveTo", { stage: t(("leads.stage." + next) as Key) })} className="tap grid size-7 place-items-center rounded-lg bg-muted text-muted-foreground hover:text-foreground"><ChevronRight className="size-4" /></button>}
        </div>
      )}
    </div>
  );
}

function ago(iso: string, now: number, t: T) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 60) return t("time.minAgo", { n: Math.max(1, m) });
  const h = Math.round(m / 60);
  if (h < 24) return t("time.hAgo", { n: h });
  return t("time.dAgo", { n: Math.round(h / 24) });
}
function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function CardBody({ lead, now, lifted }: { lead: Lead; now: number; lifted?: boolean }) {
  const { t } = useT();
  const cs = contactState(lead, now);
  return (
    <div className={cn("relative overflow-hidden rounded-xl border bg-surface p-3 pl-3.5 shadow-soft transition-[box-shadow,transform] duration-200 hover:-translate-y-px hover:shadow-md", lifted && "rotate-[1.5deg] shadow-xl", cs === "overdue" ? "border-danger/35" : "border-black/[0.07] dark:border-white/[0.08]")}>
      {cs === "overdue" && <span aria-hidden className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-danger/80" />}
      <p className="truncate pr-16 text-sm font-extrabold tracking-[-0.01em]">{lead.name}</p>
      <p className="num mt-0.5 text-xs text-muted-foreground">{formatPhone(lead.phone)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        {lead.course && <span className="rounded-md bg-muted px-1.5 py-0.5">{lead.course}</span>}
        {lead.source && <span className="inline-flex items-center gap-1 text-muted-foreground"><span aria-hidden className="size-1 rounded-full bg-muted-foreground/50" />{t(("lead.src." + lead.source) as Key)}</span>}
      </div>
      {cs === "overdue" ? (
        <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-danger-soft px-1.5 py-0.5 text-[11px] font-bold text-danger"><Clock3 className="size-3" />{lead.nextContactAt ? t("leads.callOverdue", { at: when(lead.nextContactAt) }) : t("leads.waiting", { ago: ago(lead.createdAt, now, t) })}</p>
      ) : cs === "soon" && lead.nextContactAt ? (
        <p className="mt-2 text-[11px] font-bold text-warn">{t("leads.callAt", { at: when(lead.nextContactAt) })}</p>
      ) : lead.stage === "lost" && lead.lostReason ? (
        <p className="mt-2 text-[11px] text-muted-foreground">{lead.lostReason}</p>
      ) : lead.stage === "won" ? (
        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-brand-ink"><UserCheck className="size-3.5" />{t("leads.isStudent")}</p>
      ) : lead.nextContactAt ? (
        <p className="mt-2 text-[11px] text-muted-foreground">{t("leads.callAt", { at: when(lead.nextContactAt) })}</p>
      ) : (
        <p className="mt-2 text-[11px] text-muted-foreground">{ago(lead.createdAt, now, t)}</p>
      )}
    </div>
  );
}

function ConvertDialog({ lead, options, onClose }: { lead: Lead; options: Options; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const course = options.courses.find((c) => c.id === lead.courseId);
  const groups = options.groups.slice().sort((a, b) => Number(b.course === course?.name) - Number(a.course === course?.name));
  const firstFit = groups.find((g) => g.course === course?.name && g.enrolled < g.capacity);
  const [groupId, setGroupId] = useState(firstFit?.id ?? "");
  const [pending, start] = useTransition();
  const go = () =>
    start(async () => {
      const r = await convertLead(lead.id, groupId || null);
      if (!r.ok) { toast.error(err(r.error)); return; }
      onClose();
      flowToast(t, t("leads.converted", { name: lead.name }), r.data.steps, { label: t("student.openProfile"), onClick: () => router.push("/app/student?id=" + r.data.studentId) });
      router.refresh();
    });
  return (
    <SheetDialog title={t("leads.convertTitle")} description={t("leads.convertSub", { name: lead.name })} onClose={onClose}>
      <div className="grid gap-4">
        <Field label={t("student.group")}>
          <NativeSelect value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{t("student.noGroupYet")}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id} disabled={g.enrolled >= g.capacity}>
                {g.name + " · " + g.course + " · " + g.enrolled + "/" + g.capacity + (g.enrolled >= g.capacity ? " · " + t("group.full") : "")}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <ul className="grid gap-1.5 rounded-xl bg-muted/70 p-3 text-[13px]">
          {(["profile", "group", "invoice", "schedule", "message"] as const).filter((s) => groupId || s === "profile").map((s) => (
            <li key={s} className="flex items-center gap-2"><ArrowRight className="size-3.5 text-brand-ink" />{t(("flow.step." + s) as Key)}</li>
          ))}
        </ul>
        <Button size="lg" onClick={go} disabled={pending}>{t("leads.convertCta")}</Button>
      </div>
    </SheetDialog>
  );
}

const LOST_REASONS = ["leads.lost.price", "leads.lost.time", "leads.lost.other", "leads.lost.noAnswer"] as const;
function LostDialog({ lead, onClose, onDone }: { lead: Lead; onClose: () => void; onDone: (reason: string) => void }) {
  const { t } = useT();
  const [reason, setReason] = useState("");
  return (
    <SheetDialog title={t("leads.lostTitle")} description={lead.name} onClose={onClose}>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1.5">
          {LOST_REASONS.map((k) => <Chip key={k} on={reason === t(k)} onClick={() => setReason(t(k))}>{t(k)}</Chip>)}
        </div>
        <Input value={reason} onChange={(e) => setReason(e.target.value.slice(0, 200))} placeholder={t("leads.lostPh")} aria-label={t("leads.lostPh")} />
        <Button size="lg" disabled={reason.trim().length < 2} onClick={() => onDone(reason.trim())}>{t("leads.lostCta")}</Button>
      </div>
    </SheetDialog>
  );
}

/** ISO instant -> "YYYY-MM-DDTHH:mm" in Tashkent (UTC+5, no DST) for a datetime-local input. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  return new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 16);
}

function LeadSheet({ lead, options, canConvert, onClose, onConvert, onLost }: { lead: Lead; options: Options; canConvert: boolean; onClose: () => void; onConvert: () => void; onLost: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [state, action] = useActionState(updateLead, undefined);
  const [next, setNext] = useState(toLocalInput(lead.nextContactAt));
  useEffect(() => {
    if (state?.ok) { toast.success(t("common.saved")); onClose(); router.refresh(); }
    else if (state && !state.ok) toast.error(err(state.error));
  }, [state, onClose, router, t, err]);
  const quick = (hours: number) => {
    const d = new Date(Date.now() + hours * 3600_000);
    if (hours >= 24) d.setUTCHours(5, 0, 0, 0); // 10:00 in Tashkent
    setNext(toLocalInput(d.toISOString()));
  };
  const closed = lead.stage === "won" || lead.stage === "lost";
  return (
    <SheetDialog title={lead.name} description={[lead.course, lead.source ? t(("lead.src." + lead.source) as Key) : null].filter(Boolean).join(" · ") || undefined} onClose={onClose}>
      <div className="mb-4 flex gap-2">
        <a href={"tel:" + lead.phone} className="tap inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-surface"><Phone className="size-4" />{formatPhone(lead.phone)}</a>
        {lead.studentId && <Link href={"/app/student?id=" + lead.studentId} className="tap inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold">{t("student.openProfile")}</Link>}
      </div>
      <form action={action} className="grid gap-4">
        <input type="hidden" name="id" value={lead.id} />
        <input type="hidden" name="nextContactAt" value={next ? next + ":00+05:00" : ""} />
        {!closed && (
          <Field label={t("lead.nextContact")}>
            <div className="grid gap-2">
              <Input type="datetime-local" value={next} onChange={(e) => setNext(e.target.value)} />
              <div className="flex flex-wrap gap-1.5">
                <Chip on={false} onClick={() => quick(2)}>{t("leads.in2h")}</Chip>
                <Chip on={false} onClick={() => quick(24)}>{t("leads.tomorrow")}</Chip>
                <Chip on={false} onClick={() => quick(72)}>{t("leads.in3d")}</Chip>
                {next && <Chip on={false} onClick={() => setNext("")}><X className="inline size-3" /> {t("leads.noTime")}</Chip>}
              </div>
            </div>
          </Field>
        )}
        <Field label={t("lead.course")}>
          <NativeSelect name="courseId" defaultValue={lead.courseId ?? ""}>
            <option value="">—</option>
            {options.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label={t("student.notes")}>
          <Textarea name="note" defaultValue={lead.note ?? ""} maxLength={2000} rows={3} placeholder={t("leads.notePh")} />
        </Field>
        <SubmitButton size="lg">{t("common.save")}</SubmitButton>
      </form>
      {!closed && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {canConvert && <Button variant="outline" size="lg" onClick={onConvert} className="gap-2"><UserCheck className="size-4" />{t("leads.convertShort")}</Button>}
          <Button variant="ghost" size="lg" onClick={onLost} className={cn("text-muted-foreground", !canConvert && "col-span-2")}>{t("leads.lostShort")}</Button>
        </div>
      )}
    </SheetDialog>
  );
}
