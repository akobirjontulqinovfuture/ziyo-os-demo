import { cn } from "@/lib/utils";

/** ZIYO mark: an ink tile with a sunrise arc. "Ziyo" means light; the arc is the first light over a line. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" className="fill-[#111827] dark:fill-[#e8eaed]" />
      <path d="M8 21.5a8 8 0 0 1 16 0" fill="none" stroke="#10B981" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M6.5 24.5h19" className="stroke-white dark:stroke-[#0d1014]" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-heading", className)}>
      <Mark className="size-7" />
      {!compact && (
        <span className="text-[17px] font-extrabold tracking-[-0.03em]">
          ziyo<span className="text-brand">.</span>
          <span className="ml-1 rounded-md bg-ink px-1.5 py-0.5 align-[2px] text-[10px] font-bold tracking-wider text-surface">OS</span>
        </span>
      )}
    </span>
  );
}
