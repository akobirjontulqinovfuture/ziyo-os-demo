import { ZodError } from "zod";
import { flushDb, pgErrorCode } from "@/lib/db";
import { notifyChange } from "@/demo/live";
import { Forbidden } from "./context";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };

export const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
export const fail = (error: string, fields?: Record<string, string>): Result<never> => ({ ok: false, error, fields });

/** Turns thrown errors into stable error keys the UI translates. Internals never reach the browser. */
export function toResult(e: unknown): Result<never> {
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[String(i.path[0] ?? "form")] = i.message;
    return fail("invalid", fields);
  }
  if (e instanceof Forbidden) return fail("forbidden");
  const code = pgErrorCode(e);
  if (code === "42501") return fail("forbidden"); // RLS said no
  if (code === "23505") return fail("duplicate");
  if (code === "23503") return fail("in_use");
  if (code === "23514") return fail("invalid");
  const msg = e instanceof Error ? e.message : "";
  if (/^[a-z_]+$/.test(msg) && msg.length < 40) return fail(msg);
  console.error("[action]", e);
  return fail("server");
}

export async function guard<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    // Browser database: make the write durable before the UI says "done", so a reload right after keeps it.
    await flushDb();
    notifyChange();
    return ok(data);
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    return toResult(e);
  }
}
