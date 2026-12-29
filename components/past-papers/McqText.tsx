"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { QuestionText, Seg } from "@/lib/topical";
import { Crop, quietButton } from "./Crop";

/** The paper prints one word in bold ("not"), typed as **not**. A number such as $12 100 never breaks over two lines. */
export function Words({ children }: { children: string }) {
  const whole = children.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");
  const out: ReactNode[] = whole.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-bold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
  return <span className="whitespace-pre-line">{out}</span>;
}

/** The mark beside an answer once it is known, so right and wrong never rest on colour alone. */
function Mark({ right }: { right: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="mt-1 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={right ? "m4.5 10.5 3.6 3.6 7.4-8.2" : "m5.5 5.5 9 9m0-9-9 9"} />
    </svg>
  );
}

/**
 * A multiple choice question in real text, where the wording is typed. The
 * student taps the answer itself. Same rules as the letter buttons: a wrong
 * answer goes quiet, the rest stay live until the right one is found.
 */
export function McqText({ text, n, correct, wrong, out, onPick }: { text: QuestionText; n: number; correct?: string; wrong: string[]; out: boolean; onPick: (letter: string) => void }) {
  return (
    <>
      <p className="max-w-[62ch] text-[17px] leading-relaxed text-foreground">
        <Words>{text.stem}</Words>
      </p>
      <div role="group" aria-label={`Your answer to question ${n}`} className="mt-4 space-y-2">
        {text.options.map((option, i) => {
          const L = "ABCD"[i];
          const missed = wrong.includes(L);
          const right = out && L === correct;
          const live = !out && !missed;
          return (
            <button
              key={L}
              type="button"
              disabled={!live}
              onClick={() => onPick(L)}
              className={cn(
                "flex min-h-12 w-full items-start gap-3 rounded-field border px-4 py-3 text-left text-[17px] leading-snug transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-default",
                live && "border-white/[0.16] bg-white/[0.02] text-foreground hover:border-white/30 hover:bg-white/[0.05]",
                right && "border-success bg-success-soft text-success",
                missed && "border-error/60 text-error",
                out && !right && !missed && "border-hairline text-faint",
              )}
            >
              <span className="w-4 shrink-0 font-bold">
                <span className="sr-only">Answer </span>
                {L}
              </span>
              <span className="min-w-0 flex-1">
                <Words>{option}</Words>
              </span>
              {(right || missed) && (
                <>
                  <Mark right={right} />
                  <span className="sr-only">{right ? ", correct" : ", wrong"}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The printed question, one tap away from the typed one. */
export function OnThePaper({ seg, night, alt, className }: { seg: Seg; night: boolean; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={quietButton}>
        {open ? "Hide the paper" : "See it on the paper"}
      </button>
      {open && (
        <div className="mt-2 overflow-hidden rounded-field">
          <Crop seg={seg} night={night} alt={alt} />
        </div>
      )}
    </div>
  );
}
