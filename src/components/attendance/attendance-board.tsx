"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, CheckCheck, Clock3, FileCheck2, History, Loader2, MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { useErrorText } from "@/components/form";
import { cn } from "@/lib/utils";
import { Burst } from "@/components/motion";
import { markAttendance, restoreAttendance } from "@/server/actions/groups";
import type { Key } from "@/i18n/t";

type Status = "present" | "absent" | "late" | "excused";
type Mark = { status: Status | null; grade: number | null; comment: string | null };
type Props = {
  lessonId: string;
  date: string;
  cancelled: boolean;
  notStarted: boolean;
  canMark: boolean;
  students: { id: string; name: string }[];
  marks: { studentId: string; status: Status; grade: number | null; comment: string | null }[];
  history: { id: number; student: string; from: string | null; to: string | null; at: string; actor: string | null }[];
};

const OPTS: { s: Status; icon: typeof Check; on: string; key: Key }[] = [
  { s: "present", icon: Check, on: "bg-brand text-brand-foreground border-brand", key: "att.present" },
  { s: "absent", icon: X, on: "bg-danger text-white border-danger", key: "att.absent" },
  { s: "late", icon: Clock3, on: "bg-warn text-white border-warn", key: "att.late" },
  { s: "excused", icon: FileCheck2, on: "bg-info text-white border-info", key: "att.excused" },
];

/** One-tap attendance: "everyone came", then tap only the exceptions. Saves itself; Undo puts the lesson back as it was. */
export function AttendanceBoard({ lessonId, cancelled, notStarted, canMark, students, marks, history }: Props) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const initial = useMemo(() => {
    const m: Record<string, Mark> = {};
    for (const s of students) {
      const x = marks.find((k) => k.studentId === s.id);
      m[s.id] = { status: x?.status ?? null, grade: x?.grade ?? null, comment: x?.comment ?? null };
    }
    return m;
  }, [students, marks]);
  const [state, setState] = useState(initial);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const sessionStart = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disabled = cancelled || !canMark;

  const flush = useCallback(async (snapshot: Record<string, Mark>, ids: Set<string>) => {
    const list = [...ids].map((id) => ({ studentId: id, ...snapshot[id] })).filter((m) => m.status !== null) as { studentId: string; status: Status; grade: number | null; comment: string | null }[];
    if (list.length === 0) return;
    setSaving("saving");
    const r = await markAttendance({ lessonId, marks: list });
    if (!r.ok) { setSaving("error"); toast.error(err(r.error)); return; }
    setSaving("saved");
    setDirty(new Set());
    if (r.data.drafted > 0) toast(t("att.drafted", { n: r.data.drafted }));
    router.refresh();
  }, [lessonId, err, router, t]);

  const stateRef = useRef(initial);
  const dirtyRef = useRef<Set<string>>(new Set());
  const change = (updates: Record<string, Partial<Mark>>) => {
    if (disabled) return;
    const next = { ...stateRef.current };
    for (const [id, u] of Object.entries(updates)) next[id] = { ...next[id], ...u };
    const d = new Set(dirtyRef.current);
    Object.keys(updates).forEach((id) => d.add(id));
    stateRef.current = next;
    dirtyRef.current = d;
    setState(next);
    setDirty(d);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { dirtyRef.current = new Set(); flush(next, d); }, 650);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, excused: 0, none: 0 };
    for (const s of students) { const st = state[s.id]?.status; if (st) c[st]++; else c.none++; }
    return c;
  }, [state, students]);

  const [wave, setWave] = useState<{ n: number; ids: string[] }>({ n: 0, ids: [] });
  const allPresent = () => {
    setWave((w) => ({ n: w.n + 1, ids: students.map((s) => s.id) }));
    change(Object.fromEntries(students.map((s) => [s.id, { status: "present" as Status }])));
  };
  const undo = async () => {
    if (timer.current) clearTimeout(timer.current);
    const prev = sessionStart.current;
    setSaving("saving");
    const r = await restoreAttendance(lessonId, students.map((s) => ({ studentId: s.id, status: prev[s.id].status, grade: prev[s.id].grade, comment: prev[s.id].comment })));
    if (!r.ok) { setSaving("error"); toast.error(err(r.error)); return; }
    setState(prev);
    stateRef.current = prev;
    dirtyRef.current = new Set();
    setDirty(new Set());
    setSaving("idle");
    toast(t("att.undone"));
    router.refresh();
  };

  return (
    <div>
      {(cancelled || notStarted || !canMark) && (
        <p className={cn("mx-4 mt-4 rounded-xl px-3.5 py-2.5 text-[13px] font-medium md:mx-5", cancelled ? "bg-muted text-muted-foreground" : !canMark ? "bg-muted text-muted-foreground" : "bg-info-soft text-info")}>
          {cancelled ? t("att.cancelledNote") : !canMark ? t("att.readOnly") : t("att.notStarted")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 md:px-5">
        {!disabled && (
          <Button onClick={allPresent} size="lg" className="h-11 gap-2 rounded-xl">
            <CheckCheck className="size-5" /> {t("att.allPresent")}
          </Button>
        )}
        <div className="num ml-auto flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold">
          <span className="text-brand-ink">{t("att.present")} {counts.present}</span>
          <span className="text-danger">{t("att.absent")} {counts.absent}</span>
          <span className="text-warn">{t("att.late")} {counts.late}</span>
          <span className="text-info">{t("att.excused")} {counts.excused}</span>
          {counts.none > 0 && <span className="text-muted-foreground">{t("att.unmarked", { n: counts.none })}</span>}
        </div>
      </div>

      <ul className="mt-3 divide-y border-t">
        {students.map((s, i) => {
          const m = state[s.id];
          return (
            <li key={s.id} className="px-4 py-2.5 md:px-5">
              {/* Tactile labeled segmented pills: 4-col thumb bar under name on phones, crisp inline pills on wider screens */}
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="num w-5 shrink-0 text-right text-xs font-semibold text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.name}</span>
                  {m?.grade && <span className="num rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-bold text-brand-ink">{m.grade}</span>}
                  <button type="button" onClick={() => setOpenRow(openRow === s.id ? null : s.id)} aria-expanded={openRow === s.id} aria-label={t("att.more")} className={cn("tap grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted lg:order-last", (m?.grade || m?.comment) && "bg-muted text-foreground")}>
                    <MessageSquare className="size-4" />
                  </button>
                </div>
                <div className="grid shrink-0 grid-cols-4 gap-1.5 rounded-2xl bg-muted/60 p-1 lg:flex lg:gap-1" role="radiogroup" aria-label={s.name}>
                  {OPTS.map((o) => {
                    const on = m?.status === o.s;
                    return (
                      <button
                        key={o.s}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={t(o.key)}
                        title={t(o.key)}
                        disabled={disabled}
                        onClick={() => { if (o.s === "present") setWave((w) => ({ n: w.n + 1, ids: [s.id] })); change({ [s.id]: { status: o.s } }); }}
                        className={cn(
                          "tap relative flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-transparent px-1.5 text-[11px] font-bold disabled:opacity-50 lg:h-10 lg:flex-row lg:gap-1.5 lg:px-3 lg:text-xs",
                          on ? o.on + " shadow-xs" : "bg-surface/80 text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                        )}
                      >
                        <o.icon className="size-4 shrink-0" strokeWidth={2.4} />
                        <span className="max-w-full truncate leading-none">{t(o.key)}</span>
                        {on && o.s === "present" && wave.n > 0 && wave.ids.includes(s.id) && <Burst key={wave.n} delay={wave.ids.length > 1 ? i * 35 : 0} />}
                      </button>
                    );
                  })}
                </div>
              </div>
              {openRow === s.id && (
                <div className="rise mt-2.5 ml-8 grid gap-2 sm:grid-cols-[auto_1fr] sm:items-center">
                  <div className="flex gap-1" role="radiogroup" aria-label={t("att.grade")}>
                    {[1, 2, 3, 4, 5].map((g) => (
                      <button key={g} type="button" disabled={disabled} role="radio" aria-checked={m?.grade === g} onClick={() => change({ [s.id]: { grade: m?.grade === g ? null : g, status: m?.status ?? "present" } })}
                        className={cn("tap num size-9 rounded-lg border text-sm font-bold", m?.grade === g ? "border-ink bg-ink text-surface" : "bg-surface")}>{g}</button>
                    ))}
                  </div>
                  <Input disabled={disabled} defaultValue={m?.comment ?? ""} maxLength={500} placeholder={t("att.commentPh")} onBlur={(e) => { if ((e.target.value || null) !== (m?.comment ?? null)) change({ [s.id]: { comment: e.target.value || null, status: m?.status ?? "present" } }); }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-16 z-10 flex items-center gap-3 border-t bg-surface/95 px-4 py-3 backdrop-blur md:px-5 lg:bottom-0" aria-live="polite">
        <span className="text-[13px] font-semibold text-muted-foreground">
          {saving === "saving" ? <span className="inline-flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" />{t("common.saving")}</span>
            : saving === "saved" ? <span className="inline-flex items-center gap-1.5 text-brand-ink"><Check className="size-3.5" />{t("att.saved")}</span>
            : saving === "error" ? <span className="text-danger">{t("err.server")}</span>
            : dirty.size ? t("common.saving") : t("att.autosave")}
        </span>
        {saving === "saved" && <button type="button" onClick={undo} className="text-[13px] font-bold underline underline-offset-4">{t("common.undo")}</button>}
        {history.length > 0 && (
          <button type="button" onClick={() => setShowHistory((v) => !v)} className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
            <History className="size-4" />{t("att.history", { n: history.length })}
          </button>
        )}
      </div>
      {showHistory && (
        <ol className="rise grid gap-1.5 border-t px-5 py-4 text-[13px]">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap gap-x-2">
              <span className="num text-muted-foreground">{new Date(h.at).toLocaleString("en-GB", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" })}</span>
              <span className="font-semibold">{h.student}</span>
              <span>{h.from ? t(("att." + h.from) as Key) + " → " : ""}{h.to ? t(("att." + h.to) as Key) : t("att.cleared")}</span>
              {h.actor && <span className="text-muted-foreground">· {h.actor}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
