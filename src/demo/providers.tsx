"use client";
import { useEffect, useState } from "react";
import { I18nProvider } from "@/i18n/client";
import { DICTS, loadDict } from "@/i18n/server";
import { useClientLocale } from "./locale";

export function DemoI18n({ children }: { children: React.ReactNode }) {
  const locale = useClientLocale();
  const [, bump] = useState(0);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  useEffect(() => { if (!DICTS[locale]) loadDict(locale).then(() => bump((n) => n + 1)); }, [locale]);
  const dict = DICTS[locale];
  return <I18nProvider dict={dict ?? DICTS.uz!} locale={dict ? locale : "uz"}>{children}</I18nProvider>;
}
