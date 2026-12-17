// Demo: importing files needs the server version (Excel parsing runs on the server).
import type { Result } from "@/server/result";

export type ImportSummary = { created: number; enrolled: number; duplicates: number; errors: { line: number; reason: string }[] };

export async function importStudents(_: unknown, _form: FormData): Promise<Result<ImportSummary>> {
  return { ok: false, error: "demo_only" };
}
