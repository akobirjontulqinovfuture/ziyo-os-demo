import { notifyChange } from "./live";

/** Static site: no server cache. Tell mounted pages the data changed (guard() flushes the write to IndexedDB). */
export function revalidatePath(..._args: unknown[]) {
  notifyChange();
}
