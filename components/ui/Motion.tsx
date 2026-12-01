import { cn } from "@/lib/cn";

/**
 * Small shared motion pieces (motion round, Dec 2026). The moves themselves
 * live in app/globals.css (.odo, .ring-draw, .tick-draw), so they stop for
 * anyone who has asked for reduced motion.
 */

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** A number that rolls in like a counter, one digit after another. Read aloud as the plain number. */
export function Odometer({ value, className }: { value: number; className?: string }) {
  const text = String(Math.max(0, Math.round(value)));
  return (
    <span className={cn("odo", className)} role="img" aria-label={text}>
      {text.split("").map((d, i) => (
        <span key={`${i}-${d}`} aria-hidden style={{ "--n": d, "--od": `${300 + i * 160}ms` } as React.CSSProperties}>
          {DIGITS.map((n) => (
            <i key={n}>{n}</i>
          ))}
        </span>
      ))}
    </span>
  );
}

/** A tick that draws itself inside a ring that draws first. Colour comes from the text colour. */
export function DrawnTick({ className, ring = true }: { className?: string; ring?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ring && <circle cx="32" cy="32" r="27" pathLength={1} className="ring-draw" transform="rotate(-90 32 32)" />}
      <path d="M20.5 33.5l8 8 15.5-17.5" pathLength={1} className="tick-draw" />
    </svg>
  );
}
