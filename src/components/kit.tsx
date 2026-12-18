import Link from "next/link";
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
    <section className={cn("card-elevated min-w-0 rounded-[20px] border border-black/[0.07] bg-surface dark:border-white/[0.08]", className)} {...rest}>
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

export function Stat({ label, value, hint, tone = "default", variant = "default", href, icon, spark, sparkHighlight, trend, foot }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "brand" | "danger"; variant?: "default" | "hero"; href?: string; icon?: React.ReactNode; spark?: number[]; sparkHighlight?: number; trend?: boolean; foot?: React.ReactNode }) {
  const hasSpark = !!spark && spark.length > 1;
  const hero = variant === "hero";
  const inner = (
    <>
      {hero ? (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-brand/20 via-brand to-brand/20" />
      ) : (
        <span aria-hidden className={cn("absolute inset-y-4 left-0 w-[3px] rounded-r-full transition-[top,bottom] duration-300 group-hover:inset-y-2.5", tone === "danger" ? "bg-danger/70" : tone === "brand" ? "bg-brand" : "bg-foreground/15")} />
      )}
      <div className="flex min-w-0 items-center gap-2">
        {icon && (
          <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-[8px] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 sm:size-7 sm:rounded-[9px] [&_svg]:size-[14px] sm:[&_svg]:size-[15px]", hero ? "bg-brand/20 text-[#34d399]" : tone === "danger" ? "bg-danger-soft text-danger" : tone === "brand" ? "bg-brand-soft text-brand-ink" : "bg-muted text-foreground/70")}>{icon}</span>
        )}
        <span className={cn("text-[12px] leading-tight font-semibold sm:truncate sm:text-[13px]", hero ? "text-white/75" : "text-muted-foreground")}>{label}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 md:mt-3.5">
        <div className={cn("num font-heading text-[clamp(16px,4.5vw,27px)] leading-none font-extrabold tracking-[-0.035em] whitespace-nowrap md:text-[30px]", hero ? "text-white" : tone === "danger" ? "text-danger" : tone === "brand" ? "text-brand-ink" : "")}>{value}</div>
        {trend && spark && <Trend data={spark} />}
      </div>
      <div className="mt-2.5 flex min-h-6 items-end justify-between gap-2 md:mt-3">
        <span className={cn("min-w-0 pb-0.5 text-[11px] leading-tight sm:truncate sm:text-xs", hero ? "text-white/60" : "text-muted-foreground")}>{hint ?? "\u00a0"}</span>
        {hasSpark && <Sparkline data={spark!} highlight={sparkHighlight} tone={hero ? "brand" : tone === "danger" ? "danger" : tone === "brand" ? "brand" : "ink"} className="!hidden !h-6 shrink-0 sm:!block sm:w-[44%] sm:max-w-[120px]" />}
      </div>
      {hasSpark && <Sparkline data={spark!} highlight={sparkHighlight} tone={hero ? "brand" : tone === "danger" ? "danger" : tone === "brand" ? "brand" : "ink"} className="mt-2 !h-5 w-full sm:!hidden" />}
      {foot && <div className="mt-2">{foot}</div>}
    </>
  );
  const cls = hero
    ? "group relative block min-w-0 overflow-hidden rounded-[20px] border border-[#0f3d2e] bg-[#0c1a15] py-3.5 pr-3.5 pl-4 text-white shadow-[0_8px_28px_-10px_rgb(16_185_129/0.28)] sm:py-4 sm:pr-4 sm:pl-5 md:py-[18px] md:pr-5 md:pl-6 dark:border-brand/30 dark:bg-[#0d1f19]"
    : "card-elevated group relative block min-w-0 overflow-hidden rounded-[20px] border border-black/[0.07] bg-surface py-3.5 pr-3.5 pl-4 sm:py-4 sm:pr-4 sm:pl-5 md:py-[18px] md:pr-5 md:pl-6 dark:border-white/[0.08]";
  return href ? (
    <Link href={href} className={cn(cls, "lift", hero ? "hover:border-brand/60" : "hover:border-foreground/20")}>
      {inner}
    </Link>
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
