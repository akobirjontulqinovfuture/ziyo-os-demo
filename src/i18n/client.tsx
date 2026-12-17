"use client";
import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { makeT, type Dict, type T } from "./t";

const Ctx = createContext<{ t: T; locale: Locale } | null>(null);

export function I18nProvider({ dict, locale, children }: { dict: Dict; locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ t: makeT(dict), locale }), [dict, locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider missing");
  return v;
}
