import { SlideNav } from "@/components/slide-nav";
import { fmtDate } from "@/demo/datefmt";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { getContext } from "@/server/context";
import { getT } from "@/i18n/server";
import { PageHeader, Card, Empty, Money , Pill } from "@/components/kit";
import { can } from "@/lib/permissions";
import { addDays, isoWeekday, weekStart, toMin, fromMin } from "@/lib/schedule";
import { todayTashkent } from "@/lib/time";
import { ensureLessons } from "@/server/domain";
import { byId, db, enrolledCount, groupPrice, saveQuiet } from "@/lib/store";
import { lessonsBetween, type LessonRow } from "@/server/queries/schedule";
import { cn } from "@/lib/utils";
import { QuickButton } from "@/components/quick/quick-button";
import { LessonActions } from "@/components/schedule/lesson-actions";
import { LOCALE_TAG } from "@/i18n/config";
import type { Key } from "@/i18n/t";


const COURSE_TONE = ["bg-brand-soft text-brand-ink", "bg-info-soft text-info", "bg-warn-soft text-warn", "bg-danger-soft text-danger", "bg-muted text-foreground"] as const;
const VIEWS = ["groups", "day", "week", "teachers", "rooms"] as const;
type View = (typeof VIEWS)[number];
const DAY: Key[] = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string; teacher?: string }> }) {
  const ctx = await getContext();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const teacherOnly = !can(ctx.perms, "attendance.write") && can(ctx.perms, "attendance.own");
  const view: View = (VIEWS as readonly string[]).includes(sp.view ?? "") ? (sp.view as View) : teacherOnly ? "week" : "groups";
  const today = todayTashkent();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const ws = weekStart(date);
  const editable = can(ctx.perms, "schedule.write");
  const fmtDay = (d: string) => fmtDate(locale, new Date(d + "T00:00:00Z"), "short", "UTC");

  let data: { groups: { id: string; name: string; course: string; teacher: string | null; room: string | null; days: number[]; start: string; duration: number; capacity: number; enrolled: number; price: number }[]; lessons: LessonRow[]; teachers: { id: string; name: string }[]; rooms: { id: string; name: string }[] };
  if (view === "groups") {
    const d = db();
    const groups = d.groups
      .filter((g) => !g.archived && byId(d.courses, g.course_id) && (!teacherOnly || g.teacher_id === (ctx.teacherId ?? "__none__")))
      .sort((x, y) => (x.start_time !== y.start_time ? (x.start_time < y.start_time ? -1 : 1) : x.name.localeCompare(y.name)))
      .map((g) => ({
        id: g.id, name: g.name, course: byId(d.courses, g.course_id)!.name, teacher: byId(d.teachers, g.teacher_id)?.full_name ?? null, room: byId(d.rooms, g.room_id)?.name ?? null,
        days: g.days, start: g.start_time, duration: g.duration_min, capacity: g.capacity, enrolled: enrolledCount(d, g.id), price: groupPrice(d, g),
      }));
    data = { groups, lessons: [], teachers: [], rooms: [] };
  } else {
    const from = view === "day" || view === "rooms" ? date : ws;
    const to = view === "day" || view === "rooms" ? date : addDays(ws, 6);
    // Idempotent top-up, saved quietly (mutate() here would re-render forever).
    const d0 = db();
    const before = d0.lessons.length;
    ensureLessons(d0, from, to);
    if (d0.lessons.length !== before) saveQuiet();
    const d = db();
    const lessons = lessonsBetween(d, from, to, teacherOnly ? ctx.teacherId ?? "__none__" : sp.teacher && /^[a-z0-9-]{1,40}$/.test(sp.teacher) ? sp.teacher : null);
    const teachers = d.teachers.filter((t) => t.active).sort((x, y) => x.full_name.localeCompare(y.full_name)).map((t) => ({ id: t.id, name: t.full_name }));
    const rooms = d.rooms.slice().sort((x, y) => x.name.localeCompare(y.name)).map((r) => ({ id: r.id, name: r.name }));
    data = { groups: [], lessons, teachers, rooms };
  }

  const link = (o: { view?: View; date?: string }) => {
    const u = new URLSearchParams();
    u.set("view", o.view ?? view);
    if ((o.date ?? date) !== today) u.set("date", o.date ?? date);
    if (sp.teacher && (o.view ?? view) === view) u.set("teacher", sp.teacher);
    return "/app/groups?" + u.toString();
  };
  const step = view === "week" || view === "teachers" ? 7 : 1;

  return (
    <>
      <PageHeader title={t("nav.groups")} subtitle={teacherOnly ? t("groups.mySchedule") : undefined} actions={can(ctx.perms, "groups.write") ? <QuickButton kind="group" /> : null} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SlideNav id="groups-views" className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0" label={t("groups.views")}>
          {VIEWS.filter((v) => !teacherOnly || v === "groups" || v === "day" || v === "week").map((v) => (
            <Link key={v} href={link({ view: v })} aria-current={v === view ? "page" : undefined} className={cn("tap h-9 shrink-0 rounded-full border px-3.5 text-[13px] leading-9 font-semibold", v === view ? "border-ink bg-ink text-surface" : "bg-surface text-muted-foreground hover:text-foreground")}>
              {t(("groups.view." + v) as Key)}
            </Link>
          ))}
        </SlideNav>
        {view !== "groups" && (
          <div className="flex items-center gap-1.5">
            <Link href={link({ date: addDays(date, -step) })} className="tap grid size-9 place-items-center rounded-[10px] border bg-surface hover:border-foreground/25" aria-label={t("common.prev")}><ChevronLeft className="size-4" /></Link>
            <Link href={link({ date: today })} className="tap h-9 rounded-[10px] border bg-surface px-3 text-[13px] leading-9 font-semibold hover:border-foreground/25">{t("common.today")}</Link>
            <Link href={link({ date: addDays(date, step) })} className="tap grid size-9 place-items-center rounded-[10px] border bg-surface hover:border-foreground/25" aria-label={t("common.next")}><ChevronRight className="size-4" /></Link>
            <span className="ml-2 text-sm font-semibold">{step === 7 ? fmtDay(ws) + " – " + fmtDay(addDays(ws, 6)) : fmtDay(date)}</span>
          </div>
        )}
      </div>

      {view === "groups" && (
        data.groups.length === 0 ? (
          <Card><Empty icon={<Users />} title={t("groups.empty")} text={t("groups.emptySub")} action={can(ctx.perms, "groups.write") ? <QuickButton kind="group" /> : undefined} /></Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.groups.map((g) => {
              const free = g.capacity - g.enrolled;
              return (
                <Link key={g.id} href={"/app/group?id=" + g.id} className="tap lift group min-w-0 rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft hover:border-brand/30 dark:border-white/[0.06]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-[12px] text-[15px] font-extrabold transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105", COURSE_TONE[Math.abs([...g.course].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % COURSE_TONE.length])}>{g.name.slice(0, 1)}</span>
                      <div className="min-w-0">
                      <div className="line-clamp-2 text-[16px] leading-snug font-extrabold tracking-[-0.01em] text-balance">{g.name.replace(" — ", "\u00a0— ")}</div>
                      <div className="truncate text-[13px] text-muted-foreground">{g.course}</div>
                      </div>
                    </div>
                    <Money value={g.price} className="shrink-0 text-[13px] font-bold whitespace-nowrap" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <span key={d} className={cn("grid h-6 w-7 place-items-center rounded-md text-[11px] font-bold", g.days.includes(d) ? "bg-ink text-surface" : "bg-muted text-muted-foreground")}>{t(DAY[d - 1]).slice(0, 2)}</span>
                    ))}
                    <span className="num ml-1 self-center text-[13px] font-bold">{g.start}–{fromMin(toMin(g.start) + g.duration)}</span>
                  </div>
                  <div className="mt-3 text-[13px] text-muted-foreground">{[g.teacher, g.room].filter(Boolean).join(" · ") || "—"}</div>
                  <div className="mt-3">
                    <div className="flex justify-between text-xs font-semibold"><span>{t("groups.seats", { a: g.enrolled, b: g.capacity })}</span>{free > 0 ? <span className="text-brand-ink">{t("groups.free", { n: free })}</span> : <span className="text-muted-foreground">{t("group.full")}</span>}</div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-[width] duration-500", free > 0 ? "bg-brand" : "bg-ink")} style={{ width: Math.min(100, (g.enrolled / g.capacity) * 100) + "%" }} /></div>
                  </div>
                </Link>
              );
            })}
          </div>
        )
      )}

      {view === "day" && <DayList lessons={data.lessons} editable={editable} t={t} rooms={data.rooms} />}

      {view === "week" && (
        <>
          {/* Mobile: clean vertical day-by-day stack (no cramped horizontal table on 360px phones) */}
          <div className="grid gap-2.5 md:hidden">
            {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => {
              const list = data.lessons.filter((l) => l.date === d);
              return (
                <div key={d} className={cn("card-elevated rounded-[18px] border border-black/[0.07] bg-surface p-3 dark:border-white/[0.08]", d === today && "border-brand/50 ring-2 ring-brand/50", d < today && "bg-muted/40 opacity-80")}>
                  <Link href={link({ view: "day", date: d })} className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span className={cn(d === today ? "text-brand-ink" : "text-foreground")}>{t(DAY[isoWeekday(d) - 1])}</span>
                    <span className="num text-muted-foreground">{d}</span>
                  </Link>
                  {list.length === 0 ? (
                    <span className="text-xs text-muted-foreground/70">—</span>
                  ) : (
                    <div className="grid gap-1.5">{list.map((l) => <WeekChip key={l.id} l={l} />)}</div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="scrollbar-none hidden overflow-x-auto md:block">
          <div className="grid min-w-[820px] grid-cols-7 gap-1.5 rounded-[22px] border border-black/[0.06] bg-surface/70 p-1.5 dark:border-white/[0.06]">
            {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => {
              const list = data.lessons.filter((l) => l.date === d);
              const past = d < today;
              const isToday = d === today;
              return (
                <div key={d} className={cn("flex min-h-[440px] flex-col rounded-[16px] border p-1.5 transition-colors", isToday ? "border-brand/45 bg-brand-soft/35 shadow-[inset_0_2px_0_var(--brand)] dark:bg-brand/10" : past ? "border-transparent bg-foreground/[0.045] dark:bg-white/[0.025]" : "border-black/[0.05] bg-background/70 dark:border-white/[0.05]")}>
                  <Link href={link({ view: "day", date: d })} className="mb-2 flex items-center justify-between px-1 pt-1.5 pb-1">
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <span className={cn("num font-heading text-[20px] leading-none font-extrabold tracking-[-0.03em]", isToday ? "text-brand-ink" : past ? "text-muted-foreground/70" : "text-foreground")}>{Number(d.slice(8))}</span>
                      <span className={cn("text-[12px] font-bold", isToday ? "text-brand-ink" : "text-muted-foreground")}>{t(DAY[isoWeekday(d) - 1])}</span>
                    </span>
                    {isToday ? <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-extrabold text-brand-foreground">{t("common.today")}</span> : <span className="num text-[10px] font-bold text-muted-foreground/70">{list.length || ""}</span>}
                  </Link>
                  <div className="grid content-start gap-1.5">
                    {list.map((l) => <WeekChip key={l.id} l={l} past={past} today={isToday} />)}
                    {list.length === 0 && <span className="mx-1 mt-1 rounded-lg border border-dashed border-border/80 py-3 text-center text-[11px] text-muted-foreground/50">—</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <WeekLegend lessons={data.lessons} t={t} />
        </>
      )}

      {view === "teachers" && (
        <>
          <div className="grid gap-3 md:hidden">
            {data.teachers.map((tc) => {
              const mine = data.lessons.filter((l) => l.teacher_id === tc.id && l.status === "scheduled");
              const hours = Math.round(mine.reduce((s, l) => s + l.duration, 0) / 6) / 10;
              return (
                <Card key={tc.id} className="p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="font-bold">{tc.name}</span>
                    <Pill tone="green"><span className="num">{hours}</span> {t("groups.hours")}</Pill>
                  </div>
                  <div className="grid gap-2">
                    {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => {
                      const dl = mine.filter((l) => l.date === d);
                      if (dl.length === 0) return null;
                      return (
                        <div key={d}>
                          <div className="mb-1 text-[11px] font-bold text-muted-foreground">{t(DAY[isoWeekday(d) - 1])} · <span className="num">{d.slice(8)}</span></div>
                          <div className="grid gap-1">{dl.map((l) => <WeekChip key={l.id} l={l} compact />)}</div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
            {data.teachers.length === 0 && <Card><Empty title={t("groups.noTeachers")} /></Card>}
          </div>
          <Card className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-3 font-bold">{t("group.teacher")}</th>{Array.from({ length: 7 }, (_, i) => <th key={i} className="px-2 py-3 font-bold">{t(DAY[i])} <span className="num font-medium">{addDays(ws, i).slice(8)}</span></th>)}<th className="px-3 py-3 text-right font-bold">{t("groups.hours")}</th></tr></thead>
            <tbody className="divide-y">
              {data.teachers.map((tc) => {
                const mine = data.lessons.filter((l) => l.teacher_id === tc.id && l.status === "scheduled");
                const hours = Math.round(mine.reduce((s, l) => s + l.duration, 0) / 6) / 10;
                return (
                  <tr key={tc.id} className="align-top">
                    <td className="px-4 py-3 font-bold whitespace-nowrap">{tc.name}</td>
                    {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => (
                      <td key={d} className="px-1.5 py-2"><div className="grid gap-1">{mine.filter((l) => l.date === d).map((l) => <WeekChip key={l.id} l={l} compact />)}</div></td>
                    ))}
                    <td className="num px-3 py-3 text-right font-bold">{hours}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.teachers.length === 0 && <Empty title={t("groups.noTeachers")} />}
        </Card>
        </>
      )}

      {view === "rooms" && <RoomsTimeline lessons={data.lessons} rooms={data.rooms} t={t} />}
    </>
  );
}

const ROOM_ACCENT = ["bg-brand", "bg-info", "bg-warn", "bg-foreground/60", "bg-danger/70"] as const;
function roomTone(room: string | null) {
  if (!room) return ROOM_ACCENT[3];
  const n = Number((room.match(/\d+/) ?? [])[0]);
  const h = Number.isFinite(n) && n > 0 ? n - 1 : [...room].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  return ROOM_ACCENT[Math.abs(h) % ROOM_ACCENT.length];
}

function WeekChip({ l, compact, past, today }: { l: LessonRow; compact?: boolean; past?: boolean; today?: boolean }) {
  const cancelled = l.status === "cancelled";
  const done = l.enrolled > 0 && l.marked >= l.enrolled;
  const parts = l.group.split(/\s+[—–-]\s+/);
  const track = parts[0] ?? l.group;
  const rawSub = parts.slice(1).join(" · ");
  const tagMatch = rawSub.match(/\(([^)]+)\)/);
  const tag = tagMatch?.[1] ?? null;
  const sub = rawSub.replace(/\s*\([^)]+\)/, "").trim();
  return (
    <Link href={"/app/group?id=" + l.group_id + "&lesson=" + l.id} className={cn("tap lift group/chip relative block overflow-hidden rounded-[12px] border py-2 pr-2 pl-3 text-[12.5px] leading-snug hover:border-foreground/25",
      cancelled ? "border-transparent bg-muted text-muted-foreground line-through" : past ? "border-black/[0.04] bg-surface/60 opacity-80 dark:border-white/[0.05]" : "border-black/[0.07] bg-surface shadow-[0_1px_2px_rgb(17_24_39/0.05)] dark:border-white/[0.08]",
      today && !cancelled && "bg-surface shadow-[0_2px_8px_-4px_rgb(16_185_129/0.25)]",
      l.clash && !cancelled && "border-danger bg-danger-soft")}>
      {!cancelled && <span aria-hidden className={cn("absolute inset-y-2 left-0 w-[3.5px] rounded-r-full transition-all duration-200 group-hover/chip:inset-y-1", l.clash ? "bg-danger" : roomTone(l.room), past && "opacity-50")} />}
      <div className="flex items-center justify-between gap-1">
        <span className={cn("num text-[12px] font-extrabold tracking-[-0.01em]", past && !cancelled ? "text-muted-foreground" : today ? "text-brand-ink" : "text-foreground")}>{l.start}</span>
        <span className="flex items-center gap-1">
          {tag && <span className="rounded bg-muted px-1 py-0.5 text-[9.5px] leading-none font-extrabold tracking-wide text-foreground/75">{tag}</span>}
          {done && !cancelled && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" />}
        </span>
      </div>
      <div className={cn("mt-0.5 truncate text-[12.5px] font-bold tracking-[-0.01em]", past && !cancelled && "text-muted-foreground")}>{track}</div>
      {sub && <div className={cn("truncate text-[11.5px] font-semibold", past && !cancelled ? "text-muted-foreground/80" : "text-foreground/75")}>{sub}</div>}
      {!compact && (l.room ?? l.teacher) && <div className="mt-1 truncate text-[10.5px] font-medium text-muted-foreground">{l.room ?? l.teacher}</div>}
    </Link>
  );
}

function WeekLegend({ lessons, t }: { lessons: LessonRow[]; t: (k: Key) => string }) {
  const rooms = [...new Set(lessons.filter((l) => l.status === "scheduled" && l.room).map((l) => l.room!))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (rooms.length === 0) return null;
  return (
    <div className="mt-2.5 hidden flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11px] font-semibold text-muted-foreground md:flex">
      <span className="text-muted-foreground/70">{t("groups.view.rooms")}:</span>
      {rooms.map((r) => <span key={r} className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("h-3 w-[3px] rounded-full", roomTone(r))} />{r}</span>)}
    </div>
  );
}

function DayList({ lessons, editable, t, rooms }: { lessons: LessonRow[]; editable: boolean; t: (k: Key, p?: Record<string, string | number>) => string; rooms: { id: string; name: string }[] }) {
  if (lessons.length === 0) return <Card><Empty icon={<CalendarDays />} title={t("lessons.noneDay")} /></Card>;
  return (
    <Card className="divide-y overflow-hidden">
      {lessons.map((l) => {
        const cancelled = l.status === "cancelled";
        const done = l.enrolled > 0 && l.marked >= l.enrolled;
        return (
          <div key={l.id} className={cn("flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center md:px-5", l.clash && !cancelled && "bg-danger-soft/50")}>
            <div className="num w-24 shrink-0 font-bold">{l.start}<span className="text-muted-foreground">–{fromMin(toMin(l.start) + l.duration)}</span></div>
            <div className="min-w-0 flex-1">
              <Link href={"/app/group?id=" + l.group_id + "&lesson=" + l.id} className={cn("font-bold hover:underline", cancelled && "line-through")}>{l.group}</Link>
              <div className="truncate text-[13px] text-muted-foreground">{[l.course, l.teacher, l.room].filter(Boolean).join(" · ")}</div>
              {l.clash && !cancelled && <div className="text-xs font-bold text-danger">{t("sched.clashShort")}</div>}
              {l.moved && !cancelled && <div className="text-xs font-semibold text-info">{t("sched.moved")}</div>}
              {cancelled && <div className="text-xs font-semibold text-muted-foreground">{t("sched.cancelled")}{l.note ? ": " + l.note : ""}</div>}
            </div>
            <div className="flex items-center gap-2">
              {!cancelled && l.enrolled > 0 && (
                <Link href={"/app/group?id=" + l.group_id + "&lesson=" + l.id} className={cn("tap h-9 rounded-[10px] px-3 text-[13px] leading-9 font-bold", done ? "bg-muted text-muted-foreground" : "bg-ink text-surface")}>
                  {done ? t("att.done", { a: l.marked, b: l.enrolled }) : t("att.mark")}
                </Link>
              )}
              {editable && <LessonActions lesson={{ id: l.id, date: l.date, start: l.start, roomId: l.room_id, status: l.status }} rooms={rooms} />}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function RoomsTimeline({ lessons, rooms, t }: { lessons: LessonRow[]; rooms: { id: string; name: string }[]; t: (k: Key) => string }) {
  const start = 8 * 60, end = 21 * 60, span = end - start;
  if (rooms.length === 0) return <Card><Empty title={t("groups.noRooms")} /></Card>;
  return (
    <Card className="overflow-x-auto p-4">
      <div className="min-w-[760px]">
        <div className="ml-28 flex justify-between pb-2 text-[11px] font-semibold text-muted-foreground">
          {Array.from({ length: 14 }, (_, i) => <span key={i} className="num w-0">{String(8 + i).padStart(2, "0")}</span>)}
        </div>
        <div className="grid gap-2">
          {rooms.map((r) => {
            const list = lessons.filter((l) => l.room_id === r.id && l.status === "scheduled");
            const busy = list.reduce((s, l) => s + l.duration, 0);
            return (
              <div key={r.id} className="flex items-center gap-3">
                <div className="w-25 shrink-0 truncate text-sm font-bold">{r.name}<div className="num text-[11px] font-medium text-muted-foreground">{Math.round((busy / span) * 100)}%</div></div>
                <div className="relative h-11 flex-1 rounded-xl bg-muted">
                  {list.map((l) => {
                    const left = ((toMin(l.start) - start) / span) * 100;
                    const width = (l.duration / span) * 100;
                    return (
                      <Link key={l.id} href={"/app/group?id=" + l.group_id + "&lesson=" + l.id} title={l.group + " " + l.start} className={cn("absolute top-1 bottom-1 truncate rounded-lg px-2 text-[11px] leading-9 font-bold text-surface", l.clash ? "bg-danger" : "bg-ink")} style={{ left: left + "%", width: width + "%" }}>
                        {l.start} {l.group}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
