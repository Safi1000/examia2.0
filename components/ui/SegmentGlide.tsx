"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * The sliding pill for a segmented control. Put it first inside the group
 * (segmentGroup): it finds the chosen option (aria-selected="true") and moves
 * to it, so a change is one pill gliding across, not one light going off and
 * another coming on. The first placement appears in place; only changes slide.
 * Until it has measured, the options keep their own highlight, so nothing is
 * lost without JavaScript.
 */
export function SegmentGlide() {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [slides, setSlides] = useState(false);

  useLayoutEffect(() => {
    const group = ref.current?.parentElement;
    if (!group) return;
    if (getComputedStyle(group).position === "static") group.style.position = "relative";
    const measure = () => {
      const on = group.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!on) {
        group.removeAttribute("data-glide");
        setBox(null);
        return;
      }
      group.setAttribute("data-glide", "");
      setBox({ x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight });
    };
    measure();
    const t = window.setTimeout(() => setSlides(true), 60);
    const mo = new MutationObserver(measure);
    mo.observe(group, { attributes: true, attributeFilter: ["aria-selected"], subtree: true, childList: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(group);
    return () => {
      window.clearTimeout(t);
      mo.disconnect();
      ro?.disconnect();
      group.removeAttribute("data-glide");
    };
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-0 top-0 rounded-full bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
        slides && "transition-[transform,width] duration-500 ease-[var(--ease-out)]",
        !box && "opacity-0",
      )}
      style={box ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h } : undefined}
    />
  );
}
