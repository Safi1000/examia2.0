"use client";

/**
 * "You be the examiner": read a short answer, say what it scores, then see why. One answer at a
 * time, one try each. Every answer and mark comes from the article it sits in.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { goldAction, quietAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";

export interface ExaminerRound {
  q: string;
  max: number;
  answer: string;
  right: number;
  why: string;
}

const bubble =
  "flex h-12 w-12 items-center justify-center rounded-full border text-base font-semibold tabular-nums transition-colors duration-150 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function Examiner({ rounds, next }: { rounds: ExaminerRound[]; next: { href: string; label: string } }) {
  const [calls, setCalls] = useState<number[]>([]);
  const [i, setI] = useState(0);
  const top = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 88) el.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  }, [i]);

  const r = rounds[i];
  const call = calls[i];
  const out = call !== undefined;
  const last = i === rounds.length - 1;

  return (
    <div className="mt-6">
      <p ref={top} tabIndex={-1} className="scroll-mt-28 text-sm text-muted-foreground outline-none">
        Answer {i + 1} of {rounds.length}. Written by me to show the marking.
      </p>
      <p className="mt-3 text-lg font-semibold leading-relaxed text-foreground">
        {r.q} [{r.max}]
      </p>
      <blockquote className="mt-3 text-lg leading-[1.75] text-body">
        <span className="sr-only">The answer: </span>&ldquo;{r.answer}&rdquo;
      </blockquote>

      <div role="group" aria-label={`Marks out of ${r.max}`} className="mt-5 flex max-w-[19rem] flex-wrap gap-3 sm:max-w-none">
        {Array.from({ length: r.max + 1 }, (_, n) => {
          const right = out && n === r.right;
          const wrong = out && n === call && !right;
          return (
            <button
              key={n}
              type="button"
              disabled={out}
              aria-label={`${n} ${n === 1 ? "mark" : "marks"}${right ? ", correct" : wrong ? ", not correct" : ""}`}
              onClick={() => setCalls((c) => (c.length === i ? [...c, n] : c))}
              className={cn(
                bubble,
                right
                  ? "border-success bg-success/15 text-success"
                  : wrong
                    ? "border-error/60 text-error line-through decoration-2"
                    : out
                      ? "border-hairline text-faint"
                      : "border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]",
              )}
            >
              {n}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {out && (
          <div className="mt-6 space-y-3 text-lg leading-relaxed text-body">
            <p className="font-semibold text-foreground">{call === r.right ? `Yes, ${r.right}.` : `It gets ${r.right}.`}</p>
            <p>{r.why}</p>
            {last && (
              <p className="pt-3 text-foreground">
                You called {calls.filter((c, k) => c === rounds[k].right).length} of {rounds.length}. Now try a real paper.
              </p>
            )}
          </div>
        )}
      </div>

      {out && !last && (
        <button
          type="button"
          onClick={() => {
            moved.current = true;
            setI(i + 1);
          }}
          className={cn("mt-6 w-full sm:w-auto", quietAction)}
        >
          Next answer
        </button>
      )}
      {out && last && (
        <Link prefetch={false} href={next.href} className={cn("mt-6 w-full sm:w-auto", goldAction)}>
          {next.label}
        </Link>
      )}
    </div>
  );
}
