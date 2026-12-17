// Test rejim: the data lives in src/lib/store.ts (in-memory + localStorage). This file keeps the small API the shell uses.
import { resetStore, StoreError } from "./store";

export function onBootProgress(_fn: (p: { step: string }) => void) { return () => {}; }

export async function resetDemoData() { resetStore(); }

/** Postgres-style error code carried by StoreError (23505 duplicate, 23503 in use, 23514 invalid, 42501 forbidden). */
export function pgErrorCode(e: unknown): string | undefined {
  return e instanceof StoreError ? e.code : undefined;
}
