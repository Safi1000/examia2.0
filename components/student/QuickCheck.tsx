"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { buildQuiz, type QuizFile, type QuizQuestion } from "@/lib/note-quiz";

/**
 * The quick check at the end of a note: five questions from Hamza's own
 * flashcards for that chapter, four answers each, marked straight away.
 * The score is handed back once at the end (`onDone`) and saved by the caller.
 */
export function QuickCheck({ book, slot, onDone, onClose }: { book: string; slot: string; onDone: (right: number, of: number) => void; onClose: () => void }) {
  const [file, setFile] = useState<QuizFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [qs, setQs] = useState<QuizQuestion[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/quiz/${encodeURIComponent(book)}/${encodeURIComponent(slot)}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<QuizFile>) : Promise.reject(new Error(String(r.status)))))
      .then((f) => {
        if (!alive) return;
        setFile(f);
        setQs(buildQuiz(f));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [book, slot]);

  // Each new question (and the score) takes the focus, so a screen reader reads it out.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [i, done, qs]);

  const q = qs[i];
  function choose(n: number) {
    if (picked !== null || !q) return;
    setPicked(n);
    if (n === q.right) setRight((r) => r + 1);
  }
  function next() {
    if (i + 1 < qs.length) {
      setI(i + 1);
      setPicked(null);
      return;
    }
    setDone(true);
    onDone(right, qs.length);
  }
  function again() {
    if (!file) return;
    setQs(buildQuiz(file));
    setI(0);
    setPicked(null);
    setRight(0);
    setDone(false);
  }

  const verdict =
    right === qs.length ? "Spot on. You've got this chapter." : right >= qs.length - 1 ? "Nearly all of them. Well done." : right >= Math.ceil(qs.length / 2) ? "A good start. Have another look at the ones you missed." : "Worth another read, then try again.";

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-paper" role="region" aria-label="Quick check">
      <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-4 sm:px-8">
        <span className="text-sm font-semibold uppercase tracking-[0.14em] text-brand">Quick check</span>
        <button type="button" onClick={onClose} aria-label="Back to the note" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink">
          <Icon.Close className="h-5 w-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="mx-auto w-full max-w-xl">
          {failed ? (
            <p className="pt-10 text-base text-ink-2">The quick check didn&apos;t load. Check your internet and try again in a moment.</p>
          ) : !file ? (
            <p className="pt-10 text-base text-ink-3" role="status">Getting your questions ready…</p>
          ) : !qs.length ? (
            <p className="pt-10 text-base text-ink-2">There&apos;s no quick check for this note yet.</p>
          ) : done ? (
            <div className="animate-fade-up pt-8">
              <h2 ref={heading} tabIndex={-1} className="text-5xl font-bold tabular-nums text-ink outline-none">
                {right}
                <span className="text-2xl font-semibold text-ink-3"> of {qs.length}</span>
              </h2>
              <p className="mt-3 text-lg text-ink-2">{verdict}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button type="button" onClick={onClose} className={buttonClasses({ className: "max-sm:w-full" })}>
                  Done
                </button>
                <button type="button" onClick={again} className={buttonClasses({ variant: "secondary", className: "max-sm:w-full" })}>
                  Try 5 more
                </button>
              </div>
            </div>
          ) : (
            <div key={i} className="animate-fade-up pt-4">
              {/* Where they are: one dot per question, gold up to this one. */}
              <div className="flex gap-1.5" aria-hidden>
                {qs.map((_, n) => (
                  <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= i ? "bg-brand" : "bg-surface-2")} />
                ))}
              </div>
              <p className="mt-5 text-sm tabular-nums text-ink-3">
                Question {i + 1} of {qs.length}
              </p>
              <h2 ref={heading} tabIndex={-1} className="mt-1 text-xl font-semibold leading-snug text-ink outline-none">
                {q.q}
              </h2>
              <ul className="mt-5 space-y-2.5">
                {q.options.map((o, n) => {
                  const isRight = picked !== null && n === q.right;
                  const isWrong = picked === n && n !== q.right;
                  return (
                    <li key={n}>
                      <button
                        type="button"
                        onClick={() => choose(n)}
                        disabled={picked !== null}
                        aria-pressed={picked === n}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-card border px-4 py-3.5 text-left text-base leading-relaxed transition-[border-color,background-color] duration-150",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                          isRight ? "border-success bg-success-soft text-ink" : isWrong ? "border-error bg-error-soft text-ink" : picked !== null ? "border-hairline text-ink-3" : "border-border text-ink-2 hover:border-border-strong hover:text-ink",
                        )}
                      >
                        <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm font-semibold", isRight ? "border-success text-success" : isWrong ? "border-error text-error" : "border-border text-ink-3")}>
                          {isRight ? <Icon.Check className="h-3.5 w-3.5" /> : String.fromCharCode(65 + n)}
                        </span>
                        <span className="min-w-0">{o}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {picked !== null && (
                <div className="mt-5 animate-fade-up" aria-live="polite">
                  <p className="text-base font-semibold text-ink">{picked === q.right ? "Right." : "Not quite. The ticked one is the answer."}</p>
                  {q.tip && <p className="mt-1.5 text-base text-ink-2">{q.tip}</p>}
                  <button type="button" onClick={next} autoFocus className={buttonClasses({ className: "mt-5 max-sm:w-full" })}>
                    {i + 1 < qs.length ? "Next question" : "See my score"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
