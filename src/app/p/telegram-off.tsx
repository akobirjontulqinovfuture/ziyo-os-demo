"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { useErrorText } from "@/components/form";
import { portalTelegramOff } from "@/server/actions/portal";

export function TelegramOff({ token }: { token: string }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await portalTelegramOff(token); if (!r.ok) toast.error(err(r.error)); else { toast(t("portal.tgDone")); router.refresh(); } })}>
      {t("portal.tgDisable")}
    </Button>
  );
}
