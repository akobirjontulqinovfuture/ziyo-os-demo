"use client";
// Small motion primitives shared by the app: count-up numbers, KPI sparklines and a completion burst.
import { useEffect, useId, useRef } from "react";
import { formatUZS } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Renders the final value on the server (no layout shift, no hydration gap), then counts up once on mount.
 *  Money values are formatted with thousands separators on every animation frame and carry a smaller so'm unit. */
export function CountUp({ value, money = false, duration = 900, className }: { value: number; money?: boolean; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (n: number) => (money ? formatUZS(Math.round(n), false) : String(Math.round(n)));
  useEffect(() => {
    const el = ref.current;
    // Animations always run (product preference), even when the OS asks for reduced motion.
    if (!el || value === 0) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      el.textContent = fmt(value * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.textContent = fmt(value); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, money, duration]);
  return (
    <span className={cn("num whitespace-nowrap", className)}>
      <span ref={ref}>{fmt(value)}</span>
      {money && <span className="ml-[0.3em] align-baseline text-[0.5em] font-bold tracking-normal opacity-60">so&apos;m</span>}
    </span>
  );
}

/** A tiny area sparkline that draws itself in. The last (or highlighted) point gets a dot. */
export function Sparkline({ data, tone = "brand", highlight, className }: { data: number[]; tone?: "brand" | "danger" | "ink"; highlight?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (data.length < 2) return null;
  const W = 120, H = 34, pad = 3;
  const max = Math.max(...data), min = Math.min(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [pad + (i * (W - pad * 2)) / (data.length - 1), H - pad - ((v - min) / span) * (H - pad * 2)] as const);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const area = line + " L" + pts[pts.length - 1][0].toFixed(1) + " " + H + " L" + pts[0][0].toFixed(1) + " " + H + " Z";
  const color = tone === "danger" ? "var(--danger)" : tone === "ink" ? "var(--foreground)" : "var(--brand)";
  const dot = pts[highlight ?? pts.length - 1];
  return (
    <svg viewBox={"0 0 " + W + " " + H} className={cn("spark h-9 w-full overflow-visible", className)} aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={"g" + id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={tone === "ink" ? 0.1 : 0.2} />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={"url(#g" + id + ")"} className="spark-area" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="spark-line" vectorEffect="non-scaling-stroke" />
      <circle cx={dot[0]} cy={dot[1]} r="3.2" fill={color} className="spark-dot" stroke="var(--surface)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Percent change of the last point against the first, as a small pill. */
export function Trend({ data }: { data: number[] }) {
  if (data.length < 2 || !data[0]) return null;
  const pct = Math.round(((data[data.length - 1] - data[0]) / data[0]) * 100);
  if (!Number.isFinite(pct)) return null;
  const up = pct >= 0;
  return (
    <span className={cn("num inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-extrabold", up ? "bg-brand-soft text-brand-ink" : "bg-danger-soft text-danger")}>
      {up ? "↑" : "↓"} {Math.abs(pct)}%
    </span>
  );
}

/** Emerald check burst: a ring and eight sparks. Mount it (with a changing key) to play once. */
export function Burst({ className, delay = 0 }: { className?: string; delay?: number }) {
  return (
    <span aria-hidden className={cn("burst pointer-events-none absolute inset-0 grid place-items-center [&>*]:[animation-delay:var(--bd)]", className)} style={{ ["--bd" as string]: delay + "ms" }}>
      <span className="burst-ring" />
      {Array.from({ length: 8 }, (_, i) => <span key={i} className="burst-spark" style={{ ["--a" as string]: i * 45 + "deg" }} />)}
    </span>
  );
}
