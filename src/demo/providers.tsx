"use client";
import { useEffect } from "react";
import { I18nProvider } from "@/i18n/client";
import { DICTS } from "@/i18n/server";
import { useClientLocale } from "./locale";

export function DemoI18n({ children }: { children: React.ReactNode }) {
  const locale = useClientLocale();
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return <I18nProvider dict={DICTS[locale]} locale={locale}>{children}</I18nProvider>;
}
