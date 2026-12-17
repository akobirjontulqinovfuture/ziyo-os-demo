// Demo: "server" i18n runs in the browser. The language comes from localStorage (set by the language switch).
// Uzbek ships in the main bundle; Russian and English are fetched only when chosen.
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { makeT, type Dict } from "./t";
import { uz } from "./dict/uz";

export const DICTS: Partial<Record<Locale, Dict>> = { uz };

export function loadDict(l: Locale): Promise<Dict> {
  const have = DICTS[l];
  if (have) return Promise.resolve(have);
  const p = l === "ru" ? import("./dict/ru").then((m) => m.ru as Dict) : import("./dict/en").then((m) => m.en as Dict);
  return p.then((d) => (DICTS[l] = d));
}

export function currentLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try { const v = localStorage.getItem(LOCALE_COOKIE); return isLocale(v) ? v : DEFAULT_LOCALE; } catch { return DEFAULT_LOCALE; }
}

export async function getLocale(): Promise<Locale> {
  return currentLocale();
}

export async function getT() {
  const locale = currentLocale();
  const dict = await loadDict(locale);
  return { t: makeT(dict), locale, dict };
}
