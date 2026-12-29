"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * "1 2 3 4 5" under the Paper and Mark scheme buttons: one tap to a question,
 * or to its answer. The one on screen is white with a small gold dot.
 */
export function QuestionStrip({ numbers, current, onPick, onHelp }: { numbers: number[]; current: number | null; onPick: (n: number) => void; /** Opens help with the current question. Left out when there is none. */ onHelp?: (() => void) | null }) {
  const row = useRef<HTMLOListElement>(null);

  // A long row follows the reader: the current number stays in sight.
  useEffect(() => {
    const box = row.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="true"]')?.parentElement;
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    const left = el.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft + 44 || left + el.offsetWidth > box.scrollLeft + box.clientWidth - 44) box.scrollTo({ left: left - (box.clientWidth - el.offsetWidth) / 2, behavior: "instant" });
  }, [current]);

  return (
    <nav aria-label="Go to a question" className="flex shrink-0 items-center border-b border-hairline">
      <ol ref={row} className="flex min-w-0 flex-1 overflow-x-auto overscroll-x-contain px-1 [scrollbar-width:none] sm:px-2">
        {numbers.map((n) => {
          const on = n === current;
          return (
            <li key={n} className="shrink-0">
              <button
                type="button"
                aria-label={`Question ${n}`}
                aria-current={on ? "true" : undefined}
                onClick={() => onPick(n)}
                className={cn(
                  "relative flex h-11 w-11 items-center justify-center text-[15px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold",
                  on ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {n}
                <span aria-hidden className={cn("absolute bottom-1 h-1 w-1 rounded-full bg-gold transition-opacity duration-150", on ? "opacity-100" : "opacity-0")} />
              </button>
            </li>
          );
        })}
      </ol>
      {onHelp && (
        <button type="button" onClick={onHelp} className="min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold">
          {`Help with question ${current}`}
        </button>
      )}
    </nav>
  );
}
