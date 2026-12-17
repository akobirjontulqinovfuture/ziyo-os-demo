"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { downloadExport } from "./export";

export function ExportButton({ kind, month, label }: { kind: string; month: string; label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { const r = await downloadExport(kind, month); toast.success(r.name); } catch { toast.error("Export failed"); } finally { setBusy(false); } }}
      className="tap inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-bold hover:bg-muted disabled:opacity-60">
      <Download className="size-4" />{label}
    </button>
  );
}
