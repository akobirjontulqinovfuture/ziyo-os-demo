"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Filters the current list by ?q= as you type (debounced). */
export function SearchBox({ placeholder, defaultValue }: { placeholder: string; defaultValue?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [v, setV] = useState(defaultValue ?? "");
  // Only navigate when the text really changed (a "first render" flag breaks under StrictMode's double effects
  // and would replace the URL ~200ms after load, cancelling a click the user already made).
  const applied = useRef((defaultValue ?? "").trim());
  useEffect(() => {
    if (v.trim() === applied.current) return;
    const id = setTimeout(() => {
      const u = new URLSearchParams(sp.toString());
      if (v.trim()) u.set("q", v.trim()); else u.delete("q");
      u.delete("page");
      applied.current = v.trim();
      router.replace(pathname + (u.toString() ? "?" + u.toString() : ""), { scroll: false });
    }, 220);
    return () => clearTimeout(id);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-full md:max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="pl-9" type="search" aria-label={placeholder} />
    </div>
  );
}
