"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal, MoveRight, Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, SubmitButton, useErrorText } from "@/components/form";
import { NativeSelect } from "@/components/native-select";
import { SheetDialog } from "@/components/quick/sheet-dialog";
import { ScheduleCheckBox } from "@/components/schedule-check";
import { useT } from "@/i18n/client";
import { moveLesson, setLessonStatus } from "@/server/actions/groups";

type L = { id: string; date: string; start: string; roomId: string | null; status: string };

export function LessonActions({ lesson, rooms }: { lesson: L; rooms: { id: string; name: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [moving, setMoving] = useState(false);
  const [, start] = useTransition();
  const cancel = () =>
    start(async () => {
      const r = await setLessonStatus(lesson.id, "cancelled");
      if (!r.ok) return void toast.error(err(r.error));
      toast(t("sched.cancelDone"), { cancel: { label: t("common.undo"), onClick: async () => { await setLessonStatus(lesson.id, "scheduled"); router.refresh(); } } });
      router.refresh();
    });
  const restore = () => start(async () => { const r = await setLessonStatus(lesson.id, "scheduled"); if (r.ok) { toast(t("sched.restored")); router.refresh(); } else toast.error(err(r.error)); });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="size-9" aria-label={t("sched.actions")} />}>
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {lesson.status === "scheduled" ? (
            <>
              <DropdownMenuItem onClick={() => setMoving(true)} className="h-10 gap-2"><MoveRight className="size-4" />{t("sched.move")}</DropdownMenuItem>
              <DropdownMenuItem onClick={cancel} className="h-10 gap-2 text-danger"><Ban className="size-4" />{t("sched.cancel")}</DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onClick={restore} className="h-10 gap-2"><RotateCcw className="size-4" />{t("sched.restore")}</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {moving && <MoveDialog lesson={lesson} rooms={rooms} onClose={() => setMoving(false)} />}
    </>
  );
}

function MoveDialog({ lesson, rooms, onClose }: { lesson: L; rooms: { id: string; name: string }[]; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [state, action] = useActionState(moveLesson, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const forceRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state?.ok && !state.data.check) { toast.success(t("sched.moved")); onClose(); router.refresh(); }
  }, [state, onClose, router, t]);
  const check = state?.ok ? state.data.check : undefined;
  return (
    <SheetDialog title={t("sched.move")} onClose={onClose}>
      <form ref={formRef} action={action} className="grid gap-4">
        <input type="hidden" name="id" value={lesson.id} />
        <input ref={forceRef} type="hidden" name="force" value="0" />
        {state && !state.ok && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger">{err(state.error)}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("sched.date")}><Input ref={dateRef} name="date" type="date" defaultValue={lesson.date} required /></Field>
          <Field label={t("group.time")}><Input ref={timeRef} name="start" type="time" defaultValue={lesson.start} required /></Field>
        </div>
        <Field label={t("group.room")}>
          <NativeSelect name="roomId" defaultValue={lesson.roomId ?? ""}>
            <option value="">—</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </NativeSelect>
        </Field>
        {check && (
          <ScheduleCheckBox
            check={check}
            onPick={(s) => { if (s.date && dateRef.current) dateRef.current.value = s.date; if (timeRef.current) timeRef.current.value = s.start; formRef.current?.requestSubmit(); }}
            onForce={() => { if (forceRef.current) forceRef.current.value = "1"; formRef.current?.requestSubmit(); }}
          />
        )}
        <SubmitButton size="lg" className="w-full">{t("sched.moveCta")}</SubmitButton>
      </form>
    </SheetDialog>
  );
}
