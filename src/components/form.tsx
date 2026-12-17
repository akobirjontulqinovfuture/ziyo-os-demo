"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n/t";

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("grid content-start gap-1.5", className)}>
      <span className="text-[13px] font-semibold text-foreground/85">{label}</span>
      {children}
      {error ? <span className="text-xs font-medium text-danger" role="alert">{error}</span> : hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function useFieldError() {
  const { t } = useT();
  return (fields: Record<string, string> | undefined, name: string) => {
    const code = fields?.[name];
    if (!code) return undefined;
    const key = ("err.field." + code) as Key;
    const msg = t(key);
    return msg === key ? t("err.field.generic") : msg;
  };
}

export function useErrorText() {
  const { t } = useT();
  return (code: string) => {
    const key = ("err." + code) as Key;
    const msg = t(key);
    return msg === key ? t("err.server") : msg;
  };
}

export function SubmitButton({ children, className, size, variant }: { children: React.ReactNode; className?: string; size?: "default" | "lg" | "sm"; variant?: "default" | "outline" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={className} size={size} variant={variant}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

export function PhoneInput(props: React.ComponentProps<"input">) {
  return <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" {...props} />;
}

/** Money field: digits only while typing, grouped by thousands, submits the raw number. */
export function MoneyInput({ name, defaultValue, onValue, autoFocus, id }: { name: string; defaultValue?: number; onValue?: (n: number) => void; autoFocus?: boolean; id?: string }) {
  const { t } = useT();
  const fmt = (n: string) => n.replace(/\D/g, "").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        defaultValue={defaultValue ? fmt(String(defaultValue)) : ""}
        className="num pr-14 text-[15px] font-semibold"
        onChange={(e) => {
          const v = fmt(e.target.value);
          e.target.value = v;
          onValue?.(Number(v.replace(/\s/g, "")) || 0);
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-muted-foreground">{t("fin.uzs")}</span>
    </div>
  );
}
