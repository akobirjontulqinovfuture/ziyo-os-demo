"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Horizontal strip that keeps its aria-current item in view (e.g. today's lesson on a phone). */
export function ScrollActive({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && el) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  });
  return <div ref={ref} className={className}>{children}</div>;
}
