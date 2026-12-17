import { notifyChange } from "./live";
import { getDb } from "@/lib/db";

let pending: Promise<void> | null = null;
/** Static demo: no server cache. Tell mounted pages the data changed and flush the write to IndexedDB. */
export function revalidatePath(..._args: unknown[]) {
  notifyChange();
  pending ??= Promise.resolve().then(async () => {
    try { await (await getDb()).db.syncToFs(); } finally { pending = null; }
  });
}
