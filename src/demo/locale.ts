"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";

const subs = new Set<() => void>();
function read(): Locale {
  try { const v = localStorage.getItem(LOCALE_COOKIE); return isLocale(v) ? v : DEFAULT_LOCALE; } catch { return DEFAULT_LOCALE; }
}
export function setClientLocale(l: Locale) {
  try { localStorage.setItem(LOCALE_COOKIE, l); } catch {}
  document.documentElement.lang = l;
  subs.forEach((f) => f());
}
export function useClientLocale(): Locale {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, read, () => DEFAULT_LOCALE);
}
