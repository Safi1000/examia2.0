"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export function Tabs({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  // One marker for the whole row: it slides to the chosen tab, so the eye follows
  // the change instead of seeing one line vanish and another appear.
  const listRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ x: number; w: number } | null>(null);
  const [slides, setSlides] = useState(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLElement>('[aria-selected="true"]');
      setMark(el ? { x: el.offsetLeft + 8, w: Math.max(0, el.offsetWidth - 16) } : null);
    };
    measure();
    // The first placement appears in place; only later changes slide.
    const t = window.setTimeout(() => setSlides(true), 60);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(list);
    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
    };
  }, [active, tabs]);

  // If nothing matches `active`, the first tab still takes keyboard focus.
  const focusId = tabs.some((t) => t.id === active) ? active : tabs[0]?.id;

  // Arrow keys, Home and End move focus between tabs; Enter or Space opens the
  // focused one. Moving alone never switches, because some tab sets change the
  // page under them (the archive tabs hide themselves on "Current").
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    if (!buttons.length) return;
    const at = Math.max(0, buttons.indexOf(document.activeElement as HTMLElement));
    const next =
      e.key === "Home" ? 0
      : e.key === "End" ? buttons.length - 1
      : (at + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    e.preventDefault();
    buttons[next].focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Sections"
      onKeyDown={onKeyDown}
      className={cn("relative flex gap-1 overflow-x-auto border-b border-border", className)}
    >
      {tabs.map((t) => {
        const selected = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={t.id === focusId ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              "relative min-h-11 whitespace-nowrap px-3.5 py-2.5 text-sm font-semibold transition-colors",
              selected ? "text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {t.label}
            {typeof t.count === "number" && (
              <span
                className={cn(
                  "ml-1.5 rounded-full px-1.5 py-0.5 text-xs font-bold",
                  selected ? "bg-white/[0.09] text-ink" : "bg-surface-2 text-ink-3",
                )}
              >
                {t.count}
              </span>
            )}
            {selected && !mark && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ink" />}
          </button>
        );
      })}
      {mark && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-ink",
            slides && "transition-[transform,width] duration-500 ease-[var(--ease-out)]",
          )}
          style={{ transform: `translateX(${mark.x}px)`, width: mark.w }}
        />
      )}
    </div>
  );
}
