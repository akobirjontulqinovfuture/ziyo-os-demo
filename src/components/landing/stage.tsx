"use client";
// Landing depth stage: pointer position and scroll progress become CSS variables (--mx, --my, --sp)
// that the voxel layers, floating chips and the framed app read for parallax and 3D tilt.
import { useEffect, useRef } from "react";

export function HeroStage({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.style.setProperty("--sp", "1"); return; }
    const fine = window.matchMedia("(pointer: fine)").matches;
    let tx = 0, ty = 0, x = 0, y = 0, sp = -1, raf = 0, running = false;
    const preview = el.querySelector<HTMLElement>("[data-stage-preview]");
    const progress = () => {
      if (!preview) return 1;
      const r = preview.getBoundingClientRect();
      // 0 while the preview's top sits at the bottom of the screen, 1 once it reaches 18% from the top.
      return Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.82)));
    };
    const loop = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      const p = progress();
      if (Math.abs(p - sp) > 0.001) { sp = p; el.style.setProperty("--sp", p.toFixed(3)); }
      el.style.setProperty("--mx", x.toFixed(3));
      el.style.setProperty("--my", y.toFixed(3));
      if (Math.abs(tx - x) > 0.001 || Math.abs(ty - y) > 0.001) raf = requestAnimationFrame(loop);
      else running = false;
    };
    const kick = () => { if (!running) { running = true; raf = requestAnimationFrame(loop); } };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      el.style.setProperty("--px", ((e.clientX - r.left) / r.width) * 100 + "%");
      el.style.setProperty("--py", ((e.clientY - r.top) / r.height) * 100 + "%");
      kick();
    };
    const onLeave = () => { tx = 0; ty = 0; kick(); };
    const onScroll = () => kick();
    if (fine) { el.addEventListener("pointermove", onMove); el.addEventListener("pointerleave", onLeave); }
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    kick();
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerleave", onLeave);
      removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll);
    };
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}

/** Cursor spotlight for cards marked .spot: one delegated listener writes --x/--y on the hovered card. */
export function Spotlight() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      const card = (e.target as HTMLElement | null)?.closest<HTMLElement>(".spot");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--x", e.clientX - r.left + "px");
      card.style.setProperty("--y", e.clientY - r.top + "px");
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, []);
  return null;
}
