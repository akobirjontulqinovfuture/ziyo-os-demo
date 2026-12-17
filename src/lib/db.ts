// Browser database for the static demo: a real Postgres (PGlite, WebAssembly) with the same migrations,
// row-level security and demo seed as production. Data lives in this browser only (IndexedDB).
import type { PGlite as PGliteType, Transaction } from "@electric-sql/pglite";
import { MIGRATIONS, AUTH_STUB } from "@/demo/migrations";
import { BASE_PATH } from "@/demo/base";

export type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

const DATA_DIR = "idb://ziyo-demo-v1";
const SCHEMA_VERSION = String(MIGRATIONS.length) + ":test-v2";

type State = { db: PGliteType; userId: string };
let ready: Promise<State> | null = null;
const listeners = new Set<(p: { step: string }) => void>();
export function onBootProgress(fn: (p: { step: string }) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
const progress = (step: string) => listeners.forEach((fn) => fn({ step }));

function tashkentToday() {
  return new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
}

function dropStore() {
  return new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase("/pglite/ziyo-demo-v1");
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function create(fresh: boolean): Promise<PGliteType> {
  const { PGlite, types } = await import("@electric-sql/pglite");
  progress("engine");
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    WebAssembly.compileStreaming(fetch(BASE_PATH + "/pglite/pglite.wasm")),
    WebAssembly.compileStreaming(fetch(BASE_PATH + "/pglite/initdb.wasm")),
    fetch(BASE_PATH + "/pglite/pglite.data").then((r) => r.blob()),
  ]);
  if (fresh) await dropStore();
  // PGlite's IndexedDB filesystem probes for files that do not exist yet on a brand-new store and
  // leaves that ENOENT (errno 44) as an unhandled rejection. It is expected, so keep it out of the console.
  const quiet = (e: PromiseRejectionEvent) => {
    const r = e.reason as { name?: string; errno?: number } | undefined;
    if (r?.name === "ErrnoError" && r.errno === 44) e.preventDefault();
  };
  window.addEventListener("unhandledrejection", quiet);
  setTimeout(() => window.removeEventListener("unhandledrejection", quiet), 30_000);
  // When the tab unloads mid-flush the browser closes IndexedDB under the pending write. Nothing is lost
  // that the next visit cannot rebuild, so this is not worth a console error.
  window.addEventListener("error", (e) => {
    const err = e.error as { name?: string; message?: string } | undefined;
    if (err?.name === "InvalidStateError" && /connection is closing/.test(err.message ?? "")) e.preventDefault();
  });
  const db = await PGlite.create({
    dataDir: DATA_DIR,
    relaxedDurability: true,
    pgliteWasmModule,
    initdbWasmModule,
    fsBundle,
    parsers: {
      [types.INT8]: (v: string) => Number(v),
      [types.DATE]: (v: string) => v,
      // timestamptz -> ISO 8601 with offset, like the server driver.
      [types.TIMESTAMPTZ]: (v: string) => v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"),
      [types.NUMERIC]: (v: string) => Number(v),
    },
  });
  return db;
}

async function boot(): Promise<State> {
  let db = await create(false);
  const meta = await db
    .query<{ v: string; day: string; uid: string }>("select v, day, uid from app.demo_meta limit 1")
    .then((r) => r.rows[0])
    .catch(() => undefined);
  if (meta && meta.v === SCHEMA_VERSION && meta.day === tashkentToday()) return { db, userId: meta.uid };
  const dirty = meta ?? (await db.query<{ x: boolean }>("select to_regclass('public.students') is not null as x").then((r) => r.rows[0]?.x, () => true));
  if (dirty) {
    // Schema changed, a new day started, or an earlier visit left before seeding finished: rebuild from scratch.
    await db.close();
    db = await create(true);
  }
  progress("schema");
  await db.exec(AUTH_STUB);
  for (const sql of MIGRATIONS) await db.exec(sql);
  progress("seed");
  await db.exec("set timezone = 'Asia/Tashkent'");
  const uid = (await db.query<{ id: string }>("insert into auth.users (email, raw_user_meta_data) values ('direktor@ziyo.test', $1) returning id", [JSON.stringify({ full_name: "Direktor" })])).rows[0].id;
  const { seedDemo } = await import("@/server/demo-seed");
  const q: Q = async (sql, params) => (await db.query(sql, params as unknown[])).rows as never;
  await db.exec("begin");
  await seedDemo(q as never, uid);
  await db.exec("commit");
  await db.exec("create table if not exists app.demo_meta (v text, day text, uid uuid)");
  await db.query("insert into app.demo_meta values ($1, $2, $3)", [SCHEMA_VERSION, tashkentToday(), uid]);
  await db.syncToFs();
  progress("done");
  return { db, userId: uid };
}

export function getDb(): Promise<State> {
  if (typeof window === "undefined") return new Promise(() => {});
  if (!ready) ready = boot().catch((e) => { ready = null; throw e; });
  return ready;
}

/** Writes pending changes to IndexedDB now (PGlite otherwise flushes lazily). */
export async function flushDb() {
  if (typeof window === "undefined") return;
  const s = await getDb();
  await s.db.syncToFs();
}

/** Deletes this browser's test data and builds a fresh demo centre. */
export async function resetDemoData() {
  const s = await getDb();
  await s.db.close();
  ready = (async () => {
    const db = await create(true);
    await db.close();
    return boot();
  })();
  await ready;
}

async function run<T>(role: "authenticated" | "anon" | "service_role", claims: Record<string, unknown> | null, fn: (q: Q) => Promise<T>): Promise<T> {
  const { db } = await getDb();
  return db.transaction(async (tx: Transaction) => {
    await tx.query("select set_config('role', $1, true), set_config('request.jwt.claims', $2, true)", [role, claims ? JSON.stringify(claims) : ""]);
    await tx.query("set local timezone = 'Asia/Tashkent'");
    const q: Q = async (sql, params) => (await tx.query(sql, params as unknown[])).rows as never;
    return fn(q);
  });
}

export function asUser<T>(userId: string, fn: (q: Q) => Promise<T>) {
  return run("authenticated", { sub: userId, role: "authenticated" }, fn);
}
export function asAnon<T>(fn: (q: Q) => Promise<T>) {
  return run("anon", { role: "anon" }, fn);
}
export function asService<T>(fn: (q: Q) => Promise<T>) {
  return run("service_role", { role: "service_role" }, fn);
}

export function pgErrorCode(e: unknown): string | undefined {
  return typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : undefined;
}
