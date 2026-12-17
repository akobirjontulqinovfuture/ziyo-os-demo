import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Native select: best keyboard and mobile behaviour, styled to match inputs. */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(
          "h-10 w-full appearance-none rounded-[10px] border border-input bg-surface pr-9 pl-3 text-[15px] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 md:text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, items, name }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[]; name?: string }) {
  return (
    <div className="flex gap-1 rounded-xl bg-muted p-1" role="radiogroup">
      {items.map((i) => (
        <button
          key={i.value}
          type="button"
          role="radio"
          aria-checked={value === i.value}
          onClick={() => onChange(i.value)}
          className={cn("tap h-9 flex-1 rounded-lg px-2 text-[13px] font-bold", value === i.value ? "bg-surface shadow-soft" : "text-muted-foreground hover:text-foreground")}
        >
          {i.label}
        </button>
      ))}
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  );
}
