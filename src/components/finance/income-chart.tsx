"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/i18n/client";
import { formatUZS } from "@/lib/money";

export type MonthPoint = { month: string; label: string; income: number; expenses: number };

const short = (n: number) => (n >= 1_000_000 ? (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".0", "") + " mln" : n >= 1000 ? Math.round(n / 1000) + " ming" : String(n));

export function IncomeChart({ data }: { data: MonthPoint[] }) {
  const { t } = useT();
  return (
    <div className="h-64 w-full" role="img" aria-label={t("fin.chartAria")}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
          <YAxis width={56} tickLine={false} axisLine={false} tickFormatter={short} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
          <Tooltip
            cursor={{ fill: "var(--muted)", radius: 8 }}
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 13, boxShadow: "var(--shadow-soft)" }}
            labelStyle={{ fontWeight: 700, color: "var(--foreground)" }}
            formatter={(v, name) => [formatUZS(Number(v)), name === "income" ? t("fin.income") : t("fin.expenses")]}
          />
          <Bar dataKey="income" fill="var(--brand)" radius={[6, 6, 0, 0]} maxBarSize={34} animationDuration={500} />
          <Bar dataKey="expenses" fill="var(--chart-3)" radius={[6, 6, 0, 0]} maxBarSize={34} animationDuration={500} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
