import type { ReactNode } from "react";

/**
 * Plain bars for the pages that show my own counting. The number is always
 * printed beside its bar, so nothing depends on seeing the picture. `mark` draws
 * a thin gold line across the bar (what a random order gives).
 */
export interface Bar {
  key: string;
  label: ReactNode;
  /** 0 to 100. */
  value: number;
  /** "41 in 100" */
  shown: string;
  /** "532 of 1,298" */
  detail?: string;
  mark?: number;
  /** Read out after the number, for example "random order gives 41 in 100". */
  markWords?: string;
}

export function Bars({ bars, max, label }: { bars: Bar[]; /** The value a full width bar stands for. */ max: number; label: string }) {
  const at = (n: number) => `${Math.min(100, (100 * n) / max)}%`;
  return (
    <ul aria-label={label} className="space-y-7">
      {bars.map((b) => (
        <li key={b.key}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-base font-semibold leading-snug text-foreground">{b.label}</span>
            <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{b.shown}</span>
          </div>
          <div aria-hidden className="relative mt-2.5 h-3">
            <span className="absolute inset-y-0 left-0 w-full rounded-[3px] bg-white/[0.05]" />
            <span className="absolute inset-y-0 left-0 rounded-[3px] bg-ink-3" style={{ width: at(b.value) }} />
            {b.mark !== undefined && <span className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-gold" style={{ left: at(b.mark) }} />}
          </div>
          {(b.detail || b.markWords) && (
            <p className="mt-2 text-sm tabular-nums text-faint">
              {b.detail}
              {b.markWords && <span className="sr-only">. {b.markWords}</span>}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The key under a set of bars that carry the gold line. */
export function MarkKey({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 flex items-start gap-3 text-base leading-relaxed text-muted-foreground">
      <span aria-hidden className="mt-1 h-5 w-[3px] shrink-0 rounded-full bg-gold" />
      <span>{children}</span>
    </p>
  );
}
