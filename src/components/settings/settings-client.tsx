"use client";
import { useActionState, useEffect, useState, useSyncExternalStore, useTransition } from "react";

const noopSubscribe = () => () => {};
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { Archive, ArchiveRestore, CircleCheck, CircleDashed, Download, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field, MoneyInput, PhoneInput, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect, Segmented } from "@/components/native-select";
import { SheetDialog } from "@/components/quick/sheet-dialog";
import { Card, CardHead, Empty, Money, Pill } from "@/components/kit";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/validation";
import { saveCenter, setFlow, updateCourse, setCourseActive, deleteRoom } from "@/server/actions/settings";
import { createCourse, createRoom } from "@/server/actions/groups";
import { importStudents, type ImportSummary } from "@/server/actions/onboarding";
import { setLocale } from "@/server/actions/auth";
import { resetDemoData } from "@/lib/db";
import type { Flows, Settings } from "@/server/domain";
import type { IntegrationStatus } from "@/lib/integrations/status";
import type { Key } from "@/i18n/t";

function useSaved<T>(state: { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> } | undefined, after?: () => void) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  useEffect(() => {
    if (!state) return;
    if (state.ok) { toast.success(t("common.saved")); after?.(); router.refresh(); }
    else if (!state.fields) toast.error(err(state.error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

function workHourOptions(current: string) {
  const list: string[] = [];
  for (let h = 6; h <= 23; h++) {
    list.push(String(h).padStart(2, "0") + ":00");
    list.push(String(h).padStart(2, "0") + ":30");
  }
  if (current && !list.includes(current)) {
    list.push(current);
    list.sort();
  }
  return list;
}

export function CenterOverviewAside({ stats }: { stats: { groups: number; students: number; teachers: number; rooms: number; workStart: string; workEnd: string } }) {
  const { t } = useT();
  const [resetting, setResetting] = useState(false);
  const reset = async () => {
    setResetting(true);
    toast(t("demo.resetting"));
    await resetDemoData();
    location.reload();
  };
  return (
    <div className="grid content-start gap-4">
      <Card className="p-4 sm:p-5">
        <h2 className="text-[15px] font-bold tracking-[-0.015em]">{t("set.statusTitle")}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("set.statusHint")}</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-muted/65 px-3 py-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground">{t("set.statGroups")}</div>
            <div className="num mt-0.5 font-heading text-xl font-extrabold">{stats.groups}</div>
          </div>
          <div className="rounded-xl bg-muted/65 px-3 py-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground">{t("set.statStudents")}</div>
            <div className="num mt-0.5 font-heading text-xl font-extrabold text-brand-ink">{stats.students}</div>
          </div>
          <div className="rounded-xl bg-muted/65 px-3 py-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground">{t("set.statTeachers")}</div>
            <div className="num mt-0.5 font-heading text-xl font-extrabold">{stats.teachers}</div>
          </div>
          <div className="rounded-xl bg-muted/65 px-3 py-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground">{t("set.statRooms")}</div>
            <div className="num mt-0.5 font-heading text-xl font-extrabold">{stats.rooms}</div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl border border-black/[0.06] px-3 py-2 text-xs dark:border-white/[0.06]">
          <span className="font-semibold text-muted-foreground">{t("set.statHours")}</span>
          <span className="num font-extrabold">{stats.workStart} – {stats.workEnd}</span>
        </div>
      </Card>
      <Card className="border-brand/25 bg-brand-soft/35 p-4 sm:p-5 dark:bg-brand/10">
        <div className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full bg-brand" />
          <h3 className="text-sm font-extrabold">{t("set.testModeTitle")}</h3>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{t("set.testModeHint")}</p>
        <Button type="button" variant="outline" size="sm" onClick={reset} disabled={resetting} className="mt-3.5 w-full gap-2 bg-surface">
          <RotateCcw className="size-3.5" />
          {t("demo.reset")}
        </Button>
      </Card>
    </div>
  );
}

export function CenterForm({ org, settings }: { org: { name: string; phone: string | null }; settings: Settings }) {
  const { t, locale } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(saveCenter, undefined);
  useSaved(state);
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <Card>
      <CardHead title={t("set.center")} hint={t("set.centerHint")} />
      <form action={action} className="grid items-start gap-4 px-5 pb-5 md:grid-cols-2">
        <input type="hidden" name="locale" value={settings.locale || locale} />
        <Field label={t("onb.centerName")} error={fe(fields, "name")} className="md:col-span-2"><Input name="name" required defaultValue={org.name} /></Field>
        <Field label={t("onb.centerPhone")} error={fe(fields, "phone")}><PhoneInput name="phone" defaultValue={formatPhone(org.phone ?? settings.contact_phone)} /></Field>
        <Field label={t("set.telegram")} hint={t("set.telegramHint")} error={fe(fields, "telegram")}><Input name="telegram" defaultValue={settings.contact_telegram ?? ""} placeholder="@markaz" /></Field>
        <Field label={t("set.address")} className="md:col-span-2"><Input name="address" defaultValue={settings.address ?? ""} maxLength={300} /></Field>
        <Field label={t("set.dueDay")} hint={t("set.dueDayHint")}>
          <NativeSelect name="dueDay" defaultValue={String(settings.payment_due_day)}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </NativeSelect>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("set.workStart")}>
            <NativeSelect name="workStart" defaultValue={settings.work_start} className="num">
              {workHourOptions(settings.work_start).map((hm) => <option key={hm} value={hm}>{hm}</option>)}
            </NativeSelect>
          </Field>
          <Field label={t("set.workEnd")} error={fe(fields, "workEnd")}>
            <NativeSelect name="workEnd" defaultValue={settings.work_end} className="num">
              {workHourOptions(settings.work_end).map((hm) => <option key={hm} value={hm}>{hm}</option>)}
            </NativeSelect>
          </Field>
        </div>
        <div className="md:col-span-2"><SubmitButton size="lg">{t("common.save")}</SubmitButton></div>
      </form>
    </Card>
  );
}

type Course = { id: string; name: string; price: number; active: boolean; groups: number };
export function CoursesPanel({ courses }: { courses: Course[] }) {
  const { t } = useT();
  const [edit, setEdit] = useState<Course | "new" | null>(null);
  return (
    <Card>
      <CardHead title={t("set.courses")} hint={t("set.coursesHint")} actions={<Button size="sm" onClick={() => setEdit("new")} className="gap-1.5"><Plus className="size-4" />{t("set.addCourse")}</Button>} />
      {courses.length === 0 ? <Empty title={t("set.noCourses")} /> : (
        <ul className="divide-y border-t">
          {courses.map((c) => (
            <li key={c.id} className={cn("flex items-center gap-3 px-5 py-3", !c.active && "opacity-60")}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{c.name}</span>
                <span className="block text-xs text-muted-foreground">{t("team.groupsN", { n: c.groups })}{!c.active ? " · " + t("set.archived") : ""}</span>
              </span>
              <Money value={c.price} className="font-bold" />
              <span className="text-xs text-muted-foreground">{t("team.perMonth")}</span>
              <button type="button" onClick={() => setEdit(c)} aria-label={t("common.edit")} className="tap grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="size-4" /></button>
              <ArchiveCourse id={c.id} active={c.active} />
            </li>
          ))}
        </ul>
      )}
      {edit && <CourseDialog course={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function ArchiveCourse({ id, active }: { id: string; active: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} aria-label={active ? t("set.archive") : t("set.restore")} title={active ? t("set.archive") : t("set.restore")}
      onClick={() => start(async () => { const r = await setCourseActive(id, !active); if (!r.ok) toast.error(err(r.error)); else router.refresh(); })}
      className="tap grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
      {active ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
    </button>
  );
}

function CourseDialog({ course, onClose }: { course: Course | null; onClose: () => void }) {
  const { t } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(course ? updateCourse : (createCourse as unknown as typeof updateCourse), undefined);
  useSaved(state, onClose);
  const fields = state && !state.ok ? state.fields : undefined;
  return (
    <SheetDialog title={course ? t("set.editCourse") : t("set.addCourse")} onClose={onClose}>
      <form action={action} className="grid gap-4">
        {course && <input type="hidden" name="id" value={course.id} />}
        <Field label={t("course.name")} error={fe(fields, "name")}><Input name="name" required autoFocus defaultValue={course?.name} placeholder={t("course.namePh")} /></Field>
        <Field label={t("course.price")} hint={t("set.priceHint")} error={fe(fields, "price")}><MoneyInput name="price" defaultValue={course?.price} /></Field>
        <SubmitButton size="lg">{t("common.save")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}

type Room = { id: string; name: string; capacity: number; groups: number };
export function RoomsPanel({ rooms }: { rooms: Room[] }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const fe = useFieldError();
  const [state, action] = useActionState(createRoom, undefined);
  const [key, setKey] = useState(0);
  useSaved(state, () => setKey((k) => k + 1));
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHead title={t("set.rooms")} hint={t("set.roomsHint")} />
      {rooms.length > 0 && (
        <ul className="divide-y border-t">
          {rooms.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>
              <span className="text-sm text-muted-foreground">{t("set.seatsN", { n: r.capacity })} · {t("team.groupsN", { n: r.groups })}</span>
              <button type="button" disabled={pending || r.groups > 0} aria-label={t("common.delete")} title={r.groups > 0 ? t("err.in_use") : t("common.delete")}
                onClick={() => start(async () => { const x = await deleteRoom(r.id); if (!x.ok) toast.error(err(x.error)); else router.refresh(); })}
                className="tap grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-danger disabled:opacity-30"><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <form key={key} action={action} className="flex flex-wrap items-end gap-3 border-t px-5 py-4">
        <Field label={t("group.roomName")} error={fe(state && !state.ok ? state.fields : undefined, "name")} className="min-w-40 flex-1"><Input name="name" required placeholder={t("group.roomNamePh")} /></Field>
        <Field label={t("group.capacity")} className="w-28"><Input name="capacity" type="number" min={1} max={500} defaultValue={12} required /></Field>
        <SubmitButton variant="outline">{t("set.addRoom")}</SubmitButton>
      </form>
    </Card>
  );
}

const FLOWS: (keyof Flows)[] = ["enroll_invoice", "enroll_welcome", "monthly_invoices", "absence_notice", "debt_reminder"];
export function FlowsPanel({ flows, telegram }: { flows: Flows; telegram: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [state, setState] = useState(flows);
  const toggle = async (k: keyof Flows, on: boolean) => {
    setState((s) => ({ ...s, [k]: on }));
    const r = await setFlow(k, on);
    if (!r.ok) { setState((s) => ({ ...s, [k]: !on })); toast.error(err(r.error)); return; }
    toast(on ? t("set.flowOn") : t("set.flowOff"));
    router.refresh();
  };
  return (
    <Card>
      <CardHead title={t("set.flows")} hint={t("set.flowsHint")} />
      <ul className="divide-y border-t">
        {FLOWS.map((k) => (
          <li key={k} className="flex items-start gap-4 px-5 py-4">
            <span className="min-w-0 flex-1">
              <label htmlFor={"flow-" + k} className="block cursor-pointer font-bold">{t(("flow." + k) as Key)}</label>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{t(("flow." + k + ".d") as Key)}</span>
              {(k === "enroll_welcome" || k === "absence_notice" || k === "debt_reminder") && !telegram && <span className="mt-1.5 block text-xs font-semibold text-warn">{t("set.flowDraftOnly")}</span>}
            </span>
            <Switch id={"flow-" + k} checked={state[k]} onCheckedChange={(v) => toggle(k, v)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function IntegrationsPanel({ status, linkedParents }: { status: IntegrationStatus; linkedParents: number }) {
  const { t } = useT();
  const items: { key: "telegram" | "click" | "payme"; on: boolean; env: string[] }[] = [
    { key: "telegram", on: status.telegram, env: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME", "TELEGRAM_WEBHOOK_SECRET"] },
    { key: "click", on: status.click, env: ["CLICK_SERVICE_ID", "CLICK_MERCHANT_ID", "CLICK_SECRET_KEY"] },
    { key: "payme", on: status.payme, env: ["PAYME_MERCHANT_ID", "PAYME_KEY"] },
  ];
  return (
    <div className="grid gap-4">
      {items.map((i) => (
        <Card key={i.key}>
          <div className="flex items-start gap-4 p-5">
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold", i.on ? "bg-brand-soft text-brand-ink" : "bg-muted text-muted-foreground")}>{t(("int." + i.key) as Key).slice(0, 1)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold">{t(("int." + i.key) as Key)}</h3>
                {i.on ? <Pill tone="green"><CircleCheck className="mr-1 inline size-3" />{t("common.connected")}</Pill> : <Pill tone="gray"><CircleDashed className="mr-1 inline size-3" />{t("common.notConnected")}</Pill>}
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{t(("int." + i.key + ".d") as Key)}</p>
              {i.key === "telegram" && i.on && <p className="mt-2 text-sm font-semibold">{t("int.telegram.linked", { n: linkedParents })}</p>}
              {!i.on && (
                <div className="mt-3 rounded-xl bg-muted/70 p-3 text-[13px]">
                  <p className="font-semibold">{t("int.howTo")}</p>
                  <p className="mt-1 text-muted-foreground">{t(("int." + i.key + ".how") as Key)}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5">{i.env.map((e) => <code key={e} className="rounded-md bg-surface px-1.5 py-0.5 text-xs">{e}</code>)}</p>
                </div>
              )}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ImportPanel() {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [state, action] = useActionState(importStudents, undefined);
  const [seenState, setSeenState] = useState(state);
  const [key, setKey] = useState(0);
  if (seenState !== state) { setSeenState(state); if (state?.ok) setKey((k) => k + 1); } // reset the file input after a good import
  useEffect(() => {
    if (!state) return;
    if (state.ok) router.refresh();
    else toast.error(err(state.error));
  }, [state, router, err]);
  const s: ImportSummary | null = state?.ok ? state.data : null;
  return (
    <Card>
      <CardHead title={t("set.import")} hint={t("import.hint")} />
      <form key={key} action={action} className="grid gap-4 px-5 pb-5">
        <Field label={t("import.file")}><Input name="file" type="file" accept=".xlsx,.csv" required className="h-auto py-2" /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton size="lg">{t("import.run")}</SubmitButton>
          
        </div>
      </form>
      {s && (
        <div className="rise mx-5 mb-5 rounded-xl border p-4 text-sm">
          <p className="font-bold">{t("set.importDone", { created: s.created, enrolled: s.enrolled, dup: s.duplicates })}</p>
          {s.errors.length > 0 && (
            <ul className="mt-2 grid gap-1 text-[13px] text-muted-foreground">
              {s.errors.slice(0, 20).map((e) => <li key={e.line}>{t("set.importLine", { n: e.line })}: {t(("err.field." + e.reason) as Key)}</li>)}
              {s.errors.length > 20 && <li>… +{s.errors.length - 20}</li>}
            </ul>
          )}
          <Link href="/app/students" className="mt-3 inline-block font-bold underline underline-offset-4">{t("set.importOpen")}</Link>
        </div>
      )}
    </Card>
  );
}

export function AppearancePanel() {
  const { t, locale } = useT();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false); // false during SSR, true after hydration
  return (
    <Card>
      <CardHead title={t("set.appearance")} hint={t("set.appearanceHint")} />
      <div className="grid gap-5 px-5 pb-5">
        <Field label={t("set.language")}>
          <Segmented value={locale} onChange={async (v) => { await setLocale(v); router.refresh(); }} items={[{ value: "uz", label: "O‘zbekcha" }, { value: "ru", label: "Русский" }, { value: "en", label: "English" }]} />
        </Field>
        <Field label={t("theme.label")}>
          {mounted ? <Segmented value={(theme ?? "system") as "light" | "dark" | "system"} onChange={setTheme} items={[{ value: "light", label: t("theme.light") }, { value: "dark", label: t("theme.dark") }, { value: "system", label: t("theme.system") }]} /> : <div className="h-10" />}
        </Field>
      </div>
    </Card>
  );
}
