"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { DayPicker } from "@/components/day-picker";
import { ScheduleCheckBox } from "@/components/schedule-check";
import { useT } from "@/i18n/client";
import { createGroup, updateGroup } from "@/server/actions/groups";
import { formatUZS } from "@/lib/money";
import { todayTashkent } from "@/lib/time";
import type { Options } from "@/server/options";
import { SheetDialog } from "./sheet-dialog";

export type GroupInitial = { id: string; name: string; courseId: string; teacherId: string | null; roomId: string | null; days: number[]; startTime: string; durationMin: number; capacity: number; startDate: string };

export function GroupDialog({ options, onClose, initial }: { options: Options; onClose: () => void; initial?: GroupInitial }) {
  const { t } = useT();
  const router = useRouter();
  const fe = useFieldError();
  const err = useErrorText();
  const [state, action] = useActionState(initial ? updateGroup : createGroup, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const forceRef = useRef<HTMLInputElement>(null);
  const [hideCheck, setHideCheck] = useState(false);
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) { setSeenState(state); if (state?.ok && state.data.check) setHideCheck(false); }

  useEffect(() => {
    if (state?.ok && !state.data.check) {
      toast.success(initial ? t("group.saved") : t("group.created"));
      onClose();
      router.refresh();
    }
  }, [state, onClose, router, t, initial]);

  const fields = state && !state.ok ? state.fields : undefined;
  const check = state?.ok ? state.data.check : undefined;
  return (
    <SheetDialog title={initial ? t("group.edit") : t("quick.group")} onClose={onClose} wide>
      {options.courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("group.needCourse")}</p>
      ) : (
        <form ref={formRef} action={action} className="grid gap-4" noValidate>
          {initial && <input type="hidden" name="id" value={initial.id} />}
          <input ref={forceRef} type="hidden" name="force" value="0" />
          {state && !state.ok && state.error !== "invalid" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger" role="alert">{err(state.error)}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("group.name")} error={fe(fields, "name")}>
              <Input name="name" required autoFocus defaultValue={initial?.name} placeholder={t("group.namePh")} />
            </Field>
            <Field label={t("group.course")} error={fe(fields, "courseId")}>
              <NativeSelect name="courseId" defaultValue={initial?.courseId ?? options.courses[0]?.id}>
                {options.courses.map((c) => <option key={c.id} value={c.id}>{c.name} · {formatUZS(c.price)}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field label={t("group.days")} error={fe(fields, "days")}>
            <DayPicker defaultValue={initial?.days} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t("group.time")} error={fe(fields, "startTime")}>
              <Input ref={timeRef} name="startTime" type="time" defaultValue={initial?.startTime ?? "14:00"} required />
            </Field>
            <Field label={t("group.duration")}>
              <Input name="durationMin" type="number" min={15} max={360} step={5} defaultValue={initial?.durationMin ?? 90} />
            </Field>
            <Field label={t("group.capacity")}>
              <Input name="capacity" type="number" min={1} max={500} defaultValue={initial?.capacity ?? 12} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("group.teacher")}>
              <NativeSelect name="teacherId" defaultValue={initial?.teacherId ?? ""}>
                <option value="">—</option>
                {options.teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label={t("group.room")}>
              <NativeSelect name="roomId" defaultValue={initial?.roomId ?? ""}>
                <option value="">—</option>
                {options.rooms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label={t("group.startDate")}>
              <Input name="startDate" type="date" defaultValue={initial?.startDate ?? todayTashkent()} disabled={!!initial} />
            </Field>
          </div>
          {check && !hideCheck && (
            <ScheduleCheckBox
              check={check}
              onPick={(s) => { if (timeRef.current) timeRef.current.value = s.start; setHideCheck(true); if (forceRef.current) forceRef.current.value = "0"; formRef.current?.requestSubmit(); }}
              onForce={() => { if (forceRef.current) forceRef.current.value = "1"; formRef.current?.requestSubmit(); }}
            />
          )}
          <SubmitButton size="lg" className="mt-1 w-full">{initial ? t("common.save") : t("group.create")}</SubmitButton>
        </form>
      )}
    </SheetDialog>
  );
}
