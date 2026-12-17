// Demo: "server" i18n runs in the browser. The language comes from localStorage (set by the language switch).
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { makeT, type Dict } from "./t";
import { uz } from "./dict/uz";
import { ru } from "./dict/ru";
import { en } from "./dict/en";

export const DICTS: Record<Locale, Dict> = { uz, ru, en };

export function currentLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try { const v = localStorage.getItem(LOCALE_COOKIE); return isLocale(v) ? v : DEFAULT_LOCALE; } catch { return DEFAULT_LOCALE; }
}

export async function getLocale(): Promise<Locale> {
  return currentLocale();
}

export async function getT() {
  const locale = currentLocale();
  return { t: makeT(DICTS[locale]), locale, dict: DICTS[locale] };
}
