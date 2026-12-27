"use client";

/**
 * The special switch on Focus (Hamza, 23 Dec 2026), the same as in the phone app: on, the builder raises
 * his tower at night while they focus; off, the scenes they had before. Off white when on, never gold
 * (gold is Start). It works out nothing itself: lib/groundwork-surprise.ts builderChoice says what to save.
 */
export function BuilderSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Builder: he builds a tower at night while you focus"
      onClick={() => onChange(!on)}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-full bg-black/25 pl-4 pr-2.5 text-sm font-semibold text-white/95 outline-none backdrop-blur-sm transition-colors duration-150 hover:bg-black/35 focus-visible:shadow-[0_0_0_3px_rgba(251,193,89,.9)]"
    >
      Builder
      <span aria-hidden className={`relative block h-6 w-10 rounded-full transition-colors duration-200 ${on ? "bg-white/95" : "bg-white/20"}`}>
        <span className={`absolute left-[3px] top-[3px] block h-[18px] w-[18px] rounded-full motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-[var(--ease-out)] ${on ? "translate-x-4 bg-[#1a1d20]" : "bg-white/95"}`} />
      </span>
    </button>
  );
}
