"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { PIECES, clock } from "@/lib/watch-place";

export interface Part {
  s: number;
  label: string;
}

const partAt = (parts: Part[], s: number) => parts.findLast((p) => p.s <= s);

/**
 * The bar you drag to move through a class. Gold runs up to where you are;
 * parts already watched stay lighter further along, so a skipped stretch shows.
 * Parts of the class are small gaps in the bar, your notes are dots on it.
 */
export function Timeline({
  t,
  d,
  buffered,
  seen,
  parts,
  notes,
  onSeek,
  onHold,
  turned,
}: {
  t: number;
  d: number;
  buffered: number;
  seen: boolean[];
  parts: Part[];
  notes: number[];
  onSeek: (s: number) => void;
  /** True while a finger or the mouse is on the bar. */
  onHold?: (on: boolean) => void;
  /** The whole player is turned on its side (iPhone full screen), so along the bar is down the screen. */
  turned?: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const at = (e: { clientX: number; clientY: number }) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width)) * d;
  };
  const shown = drag ?? t;
  const pct = (s: number) => `${d ? Math.min(100, (s / d) * 100) : 0}%`;
  const tip = drag ?? hover;
  const tipPart = tip === null ? undefined : partAt(parts, tip);
  const stops = parts.filter((p) => p.s > 0 && p.s < d);

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Place in the class"
      aria-valuemin={0}
      aria-valuemax={Math.round(d)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${clock(shown)} of ${clock(d)}${partAt(parts, shown) ? `, ${partAt(parts, shown)!.label}` : ""}`}
      className="group/bar relative flex h-11 w-full cursor-pointer touch-none select-none items-center outline-none"
      onPointerDown={(e) => {
        if (!d || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(at(e));
        onHold?.(true);
      }}
      onPointerMove={(e) => {
        if (!d) return;
        if (drag !== null) setDrag(at(e));
        else if (e.pointerType === "mouse") setHover(at(e));
      }}
      onPointerUp={(e) => {
        if (drag === null) return;
        onSeek(at(e));
        setDrag(null);
        onHold?.(false);
      }}
      onPointerCancel={() => {
        setDrag(null);
        onHold?.(false);
      }}
      onPointerLeave={() => setHover(null)}
      onKeyDown={(e) => {
        const to = { Home: 0, End: d - 1, PageDown: t - 60, PageUp: t + 60 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        onSeek(Math.max(0, Math.min(d, to)));
      }}
    >
      {tip !== null && d > 0 && (
        <div className="pointer-events-none absolute bottom-[calc(50%+1rem)] z-10 max-w-[70%] -translate-x-1/2 whitespace-nowrap rounded-xl bg-card-raised px-3 py-1.5 text-center shadow-lg" style={{ left: `clamp(3.5rem, ${pct(tip)}, calc(100% - 3.5rem))` }}>
          <span className="block text-sm font-semibold tabular-nums text-ink">{clock(tip)}</span>
          {tipPart && <span className="block truncate text-xs text-ink-2">{tipPart.label}</span>}
        </div>
      )}
      <div
        ref={bar}
        className={cn(
          "relative h-1.5 w-full overflow-hidden rounded-full bg-white/15 transition-[height] duration-150 group-hover/bar:h-2 group-focus-visible/bar:ring-2 group-focus-visible/bar:ring-brand group-focus-visible/bar:ring-offset-4 group-focus-visible/bar:ring-offset-black motion-reduce:transition-none",
          drag !== null && "h-2",
        )}
      >
        <div className="absolute inset-y-0 left-0 bg-white/15" style={{ width: pct(buffered) }} />
        {seen.map((on, i) => (on ? <div key={i} className="absolute inset-y-0 bg-white/30" style={{ left: `${(i / PIECES) * 100}%`, width: `${100 / PIECES + 0.05}%` }} /> : null))}
        <div className="absolute inset-y-0 left-0 bg-brand" style={{ width: pct(shown) }} />
        {stops.map((p) => (
          <div key={p.s} className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-black" style={{ left: pct(p.s) }} />
        ))}
      </div>
      {notes.map((s) => (
        <div key={s} className="pointer-events-none absolute top-[calc(50%-0.95rem)] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: pct(s) }} />
      ))}
      <div
        className={cn(
          "pointer-events-none absolute h-4 w-4 -translate-x-1/2 rounded-full bg-brand transition-transform duration-150 motion-reduce:transition-none",
          drag !== null ? "scale-125" : "[@media(hover:hover)]:scale-0 [@media(hover:hover)]:group-hover/bar:scale-100",
        )}
        style={{ left: pct(shown) }}
      />
    </div>
  );
}
