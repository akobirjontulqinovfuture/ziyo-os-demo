"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Last indicator box per strip, kept across route changes so the pill slides from the previously active tab
// to the new one even though the page content is re-mounted on navigation.
const last = new Map<string, { x: number; y: number; w: number; h: number }>();

/**
 * Tab / filter strip with one sliding indicator behind the active item.
 * The active item is the child carrying aria-current or aria-selected="true".
 */
export function SlideNav({ id, as = "nav", variant = "pill", className, indicatorClassName, label, role, children }: {
  id: string;
  as?: "nav" | "div";
  variant?: "pill" | "seg" | "tile";
  className?: string;
  indicatorClassName?: string;
  label?: string;
  role?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const ind = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = ref.current;
    const el = ind.current;
    if (!box || !el) return;
    const place = (animate: boolean) => {
      const active = box.querySelector<HTMLElement>("[aria-current]:not([aria-current='false']), [aria-selected='true']");
      if (!active) { el.style.opacity = "0"; return; }
      const next = { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight };
      const prev = last.get(id);
      const set = (b: typeof next) => {
        el.style.width = b.w + "px";
        el.style.height = b.h + "px";
        el.style.transform = "translate(" + b.x + "px," + b.y + "px)";
      };
      el.style.opacity = "1";
      if (animate && prev && (prev.x !== next.x || prev.y !== next.y || prev.w !== next.w)) {
        el.style.transition = "none";
        set(prev);
        void el.offsetWidth;
        el.style.transition = "";
        requestAnimationFrame(() => set(next));
      } else {
        set(next);
      }
      last.set(id, next);
    };
    place(true);
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    for (const c of box.children) if (c instanceof HTMLElement && c !== el) ro.observe(c);
    // Keep the active item in view on narrow screens.
    const active = box.querySelector<HTMLElement>("[aria-current]:not([aria-current='false']), [aria-selected='true']");
    if (active && box.scrollWidth > box.clientWidth) {
      const l = active.offsetLeft, r = l + active.offsetWidth;
      if (l < box.scrollLeft || r > box.scrollLeft + box.clientWidth) box.scrollLeft = l - (box.clientWidth - active.offsetWidth) / 2;
    }
    return () => ro.disconnect();
  });

  const Tag = as as "nav";
  return (
    <Tag ref={ref as never} aria-label={label} role={role} className={cn("slide-nav relative", variant === "seg" && "slide-seg", className)}>
      <span ref={ind} aria-hidden className={cn("slide-ind", "slide-ind-" + variant, indicatorClassName)} />
      {children}
    </Tag>
  );
}
