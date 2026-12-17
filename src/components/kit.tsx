import { cn } from "@/lib/utils";
import { formatUZS } from "@/lib/money";
import { Sparkline, Trend } from "@/components/motion";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-7">
      <div className="min-w-0">
        <h1 className="font-heading text-[28px] leading-[1.1] font-extrabold tracking-[-0.035em] md:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...rest }: React.ComponentProps<"section">) {
  return (
    <section className={cn("rounded-[20px] border border-black/[0.06] bg-surface shadow-soft dark:border-white/[0.06]", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHead({ title, hint, actions, className }: { title: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 pt-4 pb-3", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold tracking-[-0.01em]">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Stat({ label, value, hint, tone = "default", href, icon, spark, sparkHighlight, trend }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "brand" | "danger"; href?: string; icon?: React.ReactNode; spark?: number[]; sparkHighlight?: number; trend?: boolean }) {
  const inner = (
    <>
      <div className={cn("flex min-w-0 items-center gap-2 text-[13px] font-semibold text-muted-foreground", icon && "md:pr-10")}>
        <span aria-hidden className={cn("size-2 rounded-full", tone === "danger" ? "bg-danger" : tone === "brand" ? "bg-brand" : "bg-foreground/25")} />
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("num mt-3 font-heading text-[clamp(20px,6.4vw,28px)] leading-none whitespace-nowrap font-extrabold tracking-[-0.035em] md:text-[30px]", tone === "danger" && "text-danger", tone === "brand" && "text-brand-ink")}>{value}</div>
      {trend && spark && <div className="mt-2"><Trend data={spark} /></div>}
      {hint && <div className="mt-2.5 text-xs text-muted-foreground">{hint}</div>}
      {spark && spark.length > 1 && <Sparkline data={spark} highlight={sparkHighlight} tone={tone === "danger" ? "danger" : tone === "brand" ? "brand" : "ink"} className="mt-3 -mb-1" />}
      {icon && (
        <span aria-hidden className={cn("absolute top-4 right-4 hidden size-9 md:grid place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 md:top-5 md:right-5 [&_svg]:size-[18px]", tone === "danger" ? "bg-danger-soft text-danger" : tone === "brand" ? "bg-brand-soft text-brand-ink" : "bg-muted text-foreground/70")}>{icon}</span>
      )}
    </>
  );
  const cls = "group relative block overflow-hidden rounded-[20px] border border-black/[0.06] bg-surface p-4 shadow-soft md:p-5 dark:border-white/[0.06]";
  return href ? (
    <a href={href} className={cn(cls, "lift hover:border-foreground/15")}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Money({ value, className, unit = true }: { value: number; className?: string; unit?: boolean }) {
  return <span className={cn("num whitespace-nowrap", className)}>{formatUZS(value, unit)}</span>;
}

export function Empty({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground [&_svg]:size-5">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const tones = {
  green: "bg-brand-soft text-brand-ink",
  red: "bg-danger-soft text-danger",
  amber: "bg-warn-soft text-warn",
  blue: "bg-info-soft text-info",
  gray: "bg-muted text-muted-foreground",
} as const;
export type Tone = keyof typeof tones;

export function Pill({ tone = "gray", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2.5 ring-1 ring-inset ring-current/10 text-xs font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

/** Soft tinted avatar tones, picked by a stable hash of the name. */
const AVATAR = ["bg-brand-soft text-brand-ink", "bg-info-soft text-info", "bg-warn-soft text-warn", "bg-muted text-foreground/80", "bg-danger-soft text-danger"] as const;

export function Initials({ name, className }: { name: string; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const ini = ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-bold ring-1 ring-inset ring-current/10", AVATAR[Math.abs(h) % AVATAR.length], className)}>{ini}</span>;
}
