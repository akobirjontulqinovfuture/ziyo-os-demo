"use client";
// Income vs expenses by month. Hand-drawn SVG (no chart library): a few hundred bytes instead of ~100 KB.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { formatUZS } from "@/lib/money";

export type MonthPoint = { month: string; label: string; income: number; expenses: number };

const short = (n: number) => (n >= 1_000_000 ? (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".0", "") + " mln" : n >= 1000 ? Math.round(n / 1000) + " ming" : String(n));

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function IncomeChart({ data }: { data: MonthPoint[] }) {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 256, L = 56, T = 8, B = 28, R = 4;
  const max = niceMax(Math.max(1, ...data.map((d) => Math.max(d.income, d.expenses))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const iw = W - L - R, ih = H - T - B;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.min(34, (slot - 16) / 2);
  const y = (v: number) => T + ih - (v / max) * ih;
  const h = hover !== null ? data[hover] : null;
  return (
    <div ref={box} className="relative h-64 w-full" role="img" aria-label={t("fin.chartAria")}>
      <svg viewBox={"0 0 " + W + " " + H} className="h-full w-full overflow-visible" onMouseLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill="var(--muted-foreground)">{short(v)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = L + i * slot;
          const cx = x0 + slot / 2;
          return (
            <g key={d.month} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={x0 + 2} y={T} width={slot - 4} height={ih} rx={8} fill={hover === i ? "var(--muted)" : "transparent"} />
              {([["income", "var(--brand)", cx - bw - 2], ["expenses", "var(--chart-3)", cx + 2]] as const).map(([k, fill, x]) => {
                const v = d[k];
                const top = y(v);
                return <rect key={k} className="zc-bar" style={{ animationDelay: i * 40 + "ms" }} x={x} y={top} width={bw} height={Math.max(0, T + ih - top)} rx={6} fill={fill} />;
              })}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-2 z-10 rounded-xl border bg-popover px-3 py-2 text-[13px] shadow-soft" style={{ left: "calc(" + (((L + (hover + 0.5) * slot) / W) * 100) + "% - 70px)" }}>
          <div className="font-bold text-foreground">{h.label}</div>
          <div style={{ color: "var(--brand)" }}>{t("fin.income")}: {formatUZS(h.income)}</div>
          <div style={{ color: "var(--chart-3)" }}>{t("fin.expenses")}: {formatUZS(h.expenses)}</div>
        </div>
      )}
      <style>{".zc-bar{transform-box:fill-box;transform-origin:bottom;animation:zcGrow .6s cubic-bezier(.2,.8,.2,1) both}@keyframes zcGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}"}</style>
    </div>
  );
}
