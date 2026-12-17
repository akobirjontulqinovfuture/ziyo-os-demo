"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/kit";
import { useT } from "@/i18n/client";
import { useErrorText } from "@/components/form";
import { dismissNotification, sendNotification } from "@/server/actions/settings";

/** Messages Ziyo Flow prepared. Nothing is sent until a person presses Send. */
export function Drafts({ drafts, telegram }: { drafts: { id: string; kind: string; body: string; student: string | null; connected: boolean }[]; telegram: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const err = useErrorText();
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHead title={t("drafts.title", { n: drafts.length })} hint={telegram ? t("drafts.hint") : t("drafts.noTelegram")} />
      <ul className={"grid gap-2 px-3 pb-3 " + (pending ? "opacity-60" : "")}>
        {drafts.slice(0, 5).map((d) => (
          <li key={d.id} className="rounded-xl border bg-background p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              <span>{t(("drafts.kind." + d.kind) as "drafts.kind.welcome")}</span>
              {d.student && <span className="truncate">· {d.student}</span>}
            </div>
            <p className="mt-1.5 line-clamp-3 text-[13px] whitespace-pre-line">{d.body}</p>
            <div className="mt-2 flex gap-1.5">
              <Button
                size="sm"
                disabled={!telegram || !d.connected}
                title={!telegram ? t("drafts.noTelegram") : !d.connected ? t("drafts.parentNotConnected") : undefined}
                onClick={() => start(async () => { const r = await sendNotification(d.id); if (r.ok) { toast.success(t("drafts.sent")); router.refresh(); } else toast.error(err(r.error)); })}
              >
                <Send className="size-3.5" /> {t("drafts.send")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(d.body); toast(t("common.copied")); }}>
                <Copy className="size-3.5" /> {t("common.copy")}
              </Button>
              <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={t("common.dismiss")} onClick={() => start(async () => { await dismissNotification(d.id); router.refresh(); })}>
                <X className="size-4" />
              </Button>
            </div>
            {telegram && !d.connected && <p className="mt-1.5 text-[11px] text-muted-foreground">{t("drafts.parentNotConnected")}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
