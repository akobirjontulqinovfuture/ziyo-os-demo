"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { useErrorText } from "@/components/form";
import { useQuick } from "@/components/quick/quick-provider";
import { GroupDialog, type GroupInitial } from "@/components/quick/group-dialog";
import { archiveGroup } from "@/server/actions/groups";

export function GroupHeaderActions({ group }: { group: GroupInitial }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const { options } = useQuick();
  const [edit, setEdit] = useState(false);
  const [, start] = useTransition();
  return (
    <>
      <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="size-4" />{t("common.edit")}</Button>
      <Button variant="ghost" size="icon" aria-label={t("group.archive")} title={t("group.archive")} onClick={() => start(async () => {
        const r = await archiveGroup(group.id);
        if (!r.ok) return void toast.error(err(r.error));
        toast(t("group.archived"), { cancel: { label: t("common.undo"), onClick: async () => { await archiveGroup(group.id, true); router.refresh(); } }, duration: 8000 });
        router.push("/app/groups");
      })}><Archive className="size-4" /></Button>
      {edit && <GroupDialog options={options} initial={group} onClose={() => setEdit(false)} />}
    </>
  );
}
