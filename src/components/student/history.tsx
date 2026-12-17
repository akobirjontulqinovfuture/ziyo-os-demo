import { useT } from "@/i18n/client";
import { formatUZS } from "@/lib/money";
import type { Student360 } from "@/server/queries/student";
import type { T } from "@/i18n/t";

type Row = Student360["history"][number];

/** Turns audit rows into plain sentences ("Payment #12 voided: wrong amount"). */
export function describe(r: Row, t: T): string {
  const a = r.after ?? {};
  const b = r.before ?? {};
  const v = (o: Record<string, unknown>, k: string) => o[k] as string | number | null | undefined;
  switch (r.entity) {
    case "students":
      if (r.action === "insert") return t("hist.studentCreated");
      if (v(a, "archived_at") && !v(b, "archived_at")) return t("hist.studentArchived");
      if (!v(a, "archived_at") && v(b, "archived_at")) return t("hist.studentRestored");
      if (v(a, "notes") !== v(b, "notes") && Object.keys(a).filter((k) => a[k] !== b[k]).length === 1) return t("hist.noteChanged");
      return t("hist.studentUpdated");
    case "payments":
      if (r.action === "insert") return t("hist.paymentIn", { amount: formatUZS(Number(v(a, "amount"))), no: String(v(a, "receipt_no")) });
      if (v(a, "status") === "void") return t("hist.paymentVoid", { no: String(v(a, "receipt_no")), reason: String(v(a, "void_reason") ?? "") });
      return t("hist.paymentChanged");
    case "invoices":
      if (r.action === "insert") return t("hist.invoiceIn", { period: String(v(a, "period")).slice(0, 7), amount: formatUZS(Number(v(a, "amount")) - Number(v(a, "discount"))) });
      if (v(a, "discount") !== v(b, "discount")) return t("hist.discount", { amount: formatUZS(Number(v(a, "discount"))) });
      return t("hist.invoiceChanged");
    case "attendance":
      if (r.action === "insert") return t("hist.attendance", { status: t(("att." + v(a, "status")) as "att.present") });
      return t("hist.attendanceFix", { from: t(("att." + v(b, "status")) as "att.present"), to: t(("att." + v(a, "status")) as "att.present") });
    case "enrollments":
      if (r.action === "insert") return t("hist.enrolled");
      if (String(v(a, "active")) === "false" && String(v(b, "active")) === "true") return t("hist.left");
      return t("hist.enrollChanged");
    default:
      return r.entity + " · " + r.action;
  }
}

export function History({ rows }: { rows: Row[] }) {
  const { t } = useT();
  return (
    <ol className="relative border-t px-5 py-4">
      {rows.map((r) => (
        <li key={r.id} className="relative flex gap-3 pb-3 last:pb-0">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-border ring-4 ring-surface" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{describe(r, t)}</p>
            <p className="num text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" })}{r.actor ? " · " + r.actor : ""}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
