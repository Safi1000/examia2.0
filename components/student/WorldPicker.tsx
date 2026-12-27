"use client";

import { useEffect, useRef, useState } from "react";
import { SCENES, type WorldId } from "@/lib/groundwork-worlds/list";

/**
 * The Groundwork world picker, in the spirit of the iOS wallpaper picker: a few
 * portrait stills in a row with a short name under each, the current one
 * ringed. No paragraphs; the full line about each world is its accessible
 * description. Opens with a small scale and fade (none with reduced motion),
 * closes on a pick, a tap outside it or Escape, and hands focus back to its
 * button (the one with aria-expanded next to it). One tab stop; arrow keys
 * move between worlds. Used on the Groundwork start screen and in the focus room.
 */
export function WorldPicker({
  current,
  onPick,
  onClose,
  placement = "above",
  surprise = false,
  onSurprise,
}: {
  current: WorldId;
  /** Surprise me is the choice (a random world each block): its tile is ringed instead of a world. */
  surprise?: boolean;
  /** Given: a first tile, "Surprise me", sets the random choice. */
  onSurprise?: () => void;
  onPick: (id: WorldId) => void;
  onClose: () => void;
  /** "above": opens upward from a button at the bottom left. "below": opens downward from a button at the top right. */
  placement?: "above" | "below";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Parents pass a fresh onClose each render (the focus room re-renders every second),
  // so it lives in a ref: the open effect below runs once and never resets focus or the close timer.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const node = ref.current;
    // The button that opened it toggles it itself (closing here would open it again on the click).
    const toggle = node?.parentElement?.querySelector<HTMLButtonElement>("button[aria-expanded]");
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !toggle?.contains(e.target as Node) && close.current();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Handled: the focus room behind it stays open.
      e.preventDefault();
      close.current();
    };
    const t = setTimeout(() => document.addEventListener("pointerdown", away));
    const raf = requestAnimationFrame(() => setOpen(true));
    document.addEventListener("keydown", esc);
    ref.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      if (closing.current) clearTimeout(closing.current);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      // Closed with focus inside it (a pick, Escape): focus goes back to the button that opened it.
      const at = document.activeElement;
      if (!at || at === document.body || node?.contains(at)) toggle?.focus({ preventScroll: true });
    };
  }, []);

  const pick = (id: WorldId) => {
    if (id !== current || surprise) onPick(id);
    // Let the ring land on the new world before the card closes.
    if (closing.current) clearTimeout(closing.current);
    closing.current = setTimeout(() => close.current(), 260);
  };

  // Arrow keys move between worlds, like any radio group.
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("[role=radio]") ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    buttons[(i + step + buttons.length) % buttons.length]?.focus();
  };

  const above = placement === "above";

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Choose your scene"
      className={`absolute z-20 w-[min(22.5rem,calc(100vw-2rem))] rounded-card border border-hairline-strong bg-surface p-4 text-left text-ink shadow-[0_24px_60px_-24px_rgba(0,0,0,.8)] motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-[var(--ease-out)] ${
        above ? "bottom-full left-0 mb-2.5 origin-bottom-left" : "right-0 top-full mt-2.5 origin-top-right"
      } ${open ? "scale-100 opacity-100" : "scale-[0.96] opacity-0"}`}
    >
      <p className="label-quiet px-1 pb-3 text-ink-2">Scene</p>
      <div role="radiogroup" aria-label="Scene" onKeyDown={onKey} className={`grid gap-2.5 ${onSurprise ? "grid-cols-4" : "grid-cols-3"}`}>
        {onSurprise && (
          <button
            type="button"
            role="radio"
            aria-checked={surprise}
            aria-label="Surprise me: a different scene each session"
            tabIndex={surprise ? 0 : -1}
            onClick={() => {
              if (!surprise) onSurprise();
              if (closing.current) clearTimeout(closing.current);
              closing.current = setTimeout(() => close.current(), 260);
            }}
            className="group flex min-w-0 flex-col items-center gap-2 rounded-tile outline-none"
          >
            <span
              className={`relative flex aspect-[9/14] w-full items-center justify-center overflow-hidden rounded-field bg-surface-2 text-ink-2 ring-offset-[3px] ring-offset-surface motion-safe:transition motion-safe:duration-150 group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-brand ${
                surprise ? "ring-2 ring-ink" : "ring-1 ring-hairline group-hover:ring-hairline-strong"
              }`}
            >
              <ShuffleGlyph size={20} />
            </span>
            <span className={`max-w-full truncate text-xs leading-none ${surprise ? "font-semibold text-ink" : "font-medium text-ink-3"}`}>Surprise</span>
          </button>
        )}
        {SCENES.map((w) => {
          const on = !surprise && w.id === current;
          const short = w.title.replace(/^The\s+/, "");
          return (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={w.title}
              aria-describedby={`world-${w.id}-line`}
              title={w.blurb}
              tabIndex={on || (surprise && !onSurprise && w.id === current) ? 0 : -1}
              onClick={() => pick(w.id)}
              className="group flex min-w-0 flex-col items-center gap-2 rounded-tile outline-none"
            >
              <span
                className={`relative block aspect-[9/14] w-full overflow-hidden rounded-field ring-offset-[3px] ring-offset-surface motion-safe:transition motion-safe:duration-150 group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-brand ${
                  on ? "ring-2 ring-ink" : "ring-1 ring-hairline group-hover:ring-hairline-strong"
                }`}
                style={{ background: w.sky }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={w.thumb}
                  alt=""
                  width={78}
                  height={121}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </span>
              <span className={`max-w-full truncate text-xs leading-none ${on ? "font-semibold text-ink" : "font-medium text-ink-3"}`}>
                {short}
              </span>
              <span id={`world-${w.id}-line`} className="sr-only">
                {w.blurb}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A small mountain in a frame: the world picker's button. */
export function WorldGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="m3 17 6-7 4 4 3-2.5 5 5.5" />
      <path d="M16 7.5v3" />
      <path d="M16 7.5h2.2l-.6.8.6.8H16" />
    </svg>
  );
}

/** Two crossing arrows: the "Surprise me" (random world) choice. */
export function ShuffleGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 7h3.5c2 0 3.2 1 4.3 2.8l2.4 4.4c1.1 1.8 2.3 2.8 4.3 2.8H21" />
      <path d="M3 17h3.5c1.4 0 2.4-.5 3.2-1.4M14.3 8.4c.8-.9 1.8-1.4 3.2-1.4H21" />
      <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
    </svg>
  );
}
