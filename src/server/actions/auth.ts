// Demo: no accounts. The visitor is always the demo director; language lives in localStorage.
import { isLocale } from "@/i18n/config";
import { BASE_PATH } from "@/demo/base";
import { setClientLocale } from "@/demo/locale";

export type AuthState = { error?: string; fields?: Record<string, string>; info?: string } | undefined;

const demoOnly = async (): Promise<AuthState> => ({ error: "demo_only" });
export const signIn = (_: AuthState, __: FormData) => demoOnly();
export const signUp = (_: AuthState, __: FormData) => demoOnly();
export const sendReset = (_: AuthState, __: FormData) => demoOnly();
export const setNewPassword = (_: AuthState, __: FormData) => demoOnly();

export async function signOut() {
  window.location.href = BASE_PATH + "/";
}

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  setClientLocale(locale);
}
