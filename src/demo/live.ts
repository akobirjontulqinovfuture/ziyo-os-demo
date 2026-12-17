"use client";
// Change notifications for the browser database: every successful action bumps a version,
// and pages re-run their loaders when it changes (the static-site stand-in for router.refresh()).
import { useEffect, useState, useSyncExternalStore } from "react";

let version = 0;
const subs = new Set<() => void>();
export function notifyChange() {
  version++;
  queueMicrotask(() => subs.forEach((f) => f()));
}
export function useDbVersion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => version, () => 0);
}

/** Runs an async loader on mount, again when deps or the database change. Keeps the last data while reloading. */
export function useLoader<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: unknown } {
  const v = useDbVersion();
  const [state, setState] = useState<{ data: T | undefined; error: unknown }>({ data: undefined, error: undefined });
  useEffect(() => {
    let alive = true;
    fn().then((data) => { if (alive) setState({ data, error: undefined }); }, (error) => { console.warn("[demo]", error); if (alive) setState((s) => ({ data: s.data, error })); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return state;
}
