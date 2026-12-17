"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/server/actions/auth";
import { useT } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";
import { cn } from "@/lib/utils";

export function LocaleSwitch({ className }: { className?: string }) {
  const { locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label="Til / Язык / Language" className={cn("inline-flex rounded-[10px] border bg-surface p-0.5 text-xs font-bold", pending && "opacity-60", className)}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={l === locale}
          onClick={() => start(async () => { await setLocale(l); router.refresh(); })}
          className={cn("tap h-7 rounded-lg px-2.5 uppercase", l === locale ? "bg-ink text-surface" : "text-muted-foreground hover:text-foreground")}
        >
          {l === "uz" ? "O‘z" : l === "ru" ? "Ру" : "En"}
        </button>
      ))}
    </div>
  );
}
