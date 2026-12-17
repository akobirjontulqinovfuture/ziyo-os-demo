import { cn } from "@/lib/utils";
import { formatUZS } from "@/lib/money";
import { Sparkline, Trend } from "@/components/motion";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-7">
      <div className="min-w-0">
        <h1 className="font-heading text-[26px] leading-[1.1] font-extrabold tracking-[-0.035em] sm:text-[30px] md:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...rest }: React.ComponentProps<"section">) {
  return (
    <section className={cn("card-elevated rounded-[20px] border border-black/[0.07] bg-surface dark:border-white/[0.08]", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHead({ title, hint, actions, className }: { title: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3 md:px-5", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold tracking-[-0.015em]">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Stat({ label, value, hint, tone = "default", href, icon, spark, sparkHighlight, trend }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "brand" | "danger"; href?: string; icon?: React.ReactNode; spark?: number[]; sparkHighlight?: number; trend?: boolean }) {
  const inner = (
    <>
      <div className={cn("flex min-w-0 items-center gap-2 text-[12px] font-semibold text-muted-foreground sm:text-[13px]", icon && "md:pr-10")}>
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", tone === "danger" ? "bg-danger" : tone === "brand" ? "bg-brand" : "bg-foreground/25")} />
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("num mt-2.5 font-heading text-[clamp(18px,5.2vw,26px)] leading-none whitespace-nowrap font-extrabold tracking-[-0.035em] md:mt-3 md:text-[30px]", tone === "danger" && "text-danger", tone === "brand" && "text-brand-ink")}>{value}</div>
      {trend && spark && <div className="mt-2"><Trend data={spark} /></div>}
      {hint && <div className="mt-2 truncate text-[11px] text-muted-foreground sm:text-xs">{hint}</div>}
      {spark && spark.length > 1 && <Sparkline data={spark} highlight={sparkHighlight} tone={tone === "danger" ? "danger" : tone === "brand" ? "brand" : "ink"} className="mt-3 -mb-1" />}
      {icon && (
        <span aria-hidden className={cn("absolute top-4 right-4 hidden size-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 md:top-5 md:right-5 md:grid [&_svg]:size-[18px]", tone === "danger" ? "bg-danger-soft text-danger" : tone === "brand" ? "bg-brand-soft text-brand-ink" : "bg-muted text-foreground/70")}>{icon}</span>
      )}
    </>
  );
  const cls = "card-elevated group relative block overflow-hidden rounded-[20px] border border-black/[0.07] bg-surface p-3.5 sm:p-4 md:p-5 dark:border-white/[0.08]";
  return href ? (
    <a href={href} className={cn(cls, "lift hover:border-foreground/20")}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Money({ value, className, unit = true }: { value: number; className?: string; unit?: boolean }) {
  return <span className={cn("num whitespace-nowrap", className)}>{formatUZS(value, unit)}</span>;
}

/** Bespoke lightweight SVG illustration for empty states (zero external assets). */
function EmptyIllustration({ kind = "default" }: { kind?: "students" | "payments" | "lessons" | "leads" | "default" }) {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" fill="none" aria-hidden className="mb-3 text-muted-foreground">
      <rect x="6" y="10" width="60" height="38" rx="10" className="fill-muted/70 stroke-border" strokeWidth="1.5" />
      <rect x="14" y="19" width="22" height="4" rx="2" fill="currentColor" opacity="0.28" />
      <rect x="14" y="27" width="34" height="3.5" rx="1.75" fill="currentColor" opacity="0.18" />
      <rect x="14" y="34" width="26" height="3.5" rx="1.75" fill="currentColor" opacity="0.14" />
      <circle cx="55" cy="14" r="10" className="fill-brand-soft stroke-brand/30" strokeWidth="1.5" />
      {kind === "payments" ? (
        <path d="M51 14h8M55 10v8" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" />
      ) : kind === "lessons" ? (
        <path d="M51.5 14l2.2 2.2 4.8-4.8" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <circle cx="55" cy="14" r="3" fill="var(--brand)" />
      )}
    </svg>
  );
}

export function Empty({ icon, kind, title, text, action }: { icon?: React.ReactNode; kind?: "students" | "payments" | "lessons" | "leads" | "default"; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon ? (
        <div className="relative mb-3 grid size-12 place-items-center rounded-2xl bg-muted/80 text-muted-foreground ring-1 ring-border [&_svg]:size-5">
          {icon}
          <span aria-hidden className="absolute -top-1 -right-1 size-3 rounded-full bg-brand ring-2 ring-surface" />
        </div>
      ) : (
        <EmptyIllustration kind={kind} />
      )}
      <p className="text-[15px] font-bold tracking-[-0.01em]">{title}</p>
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
  return <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ring-current/12", tones[tone], className)}>{children}</span>;
}

/** Soft tinted avatar tones, picked by a stable hash of the name. */
const AVATAR = ["bg-brand-soft text-brand-ink", "bg-info-soft text-info", "bg-warn-soft text-warn", "bg-muted text-foreground/80", "bg-danger-soft text-danger"] as const;

export function Initials({ name, className }: { name: string; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const ini = ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-bold ring-1 ring-inset ring-current/12", AVATAR[Math.abs(h) % AVATAR.length], className)}>{ini}</span>;
}
