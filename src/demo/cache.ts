import { notifyChange } from "./live";

/** Static site: no server cache. Tell mounted pages the data changed. */
export function revalidatePath(..._args: unknown[]) {
  notifyChange();
}
