"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** One question to mark. `marks` is null when the paper's data doesn't say how many it carries. */
export interface MarkQuestion {
  n: number;
  title: string;
  /** The topic it tests, when the question is tagged. */
  topic?: string | null;
  parts: Array<{ label: string; title: string; marks: number | null }>;
}
/** What one question scored. Handed over with the mark when every question's marks are known. */
export interface MarkedQuestion {
  n: number;
  got: number;
  of: number;
}

const partsTotal = (q: MarkQuestion) => (q.parts.every((p) => p.marks != null) ? q.parts.reduce((a, p) => a + (p.marks ?? 0), 0) : null);
/** Every question's marks are known, so marking one by one can be checked and compared. */
export const marksKnown = (questions: MarkQuestion[]) => questions.length > 0 && questions.every((q) => partsTotal(q) != null);

const gold =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-5 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-40";
const round =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-lg leading-none text-foreground transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-30 disabled:hover:bg-white/[0.07] pointer-coarse:h-11 pointer-coarse:w-11";
const box =
  "h-10 w-12 rounded-field bg-band-c text-center text-base font-semibold tabular-nums text-foreground [appearance:textfield] focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold pointer-coarse:h-11 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

const draftKey = (k: string) => `ht-pp-marking-${k}`;
/** Half finished marking on this device, or null when there is none that fits this paper. */
function readDraft<T>(key: string, fits: (v: unknown) => v is T): T | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return fits(v) ? v : null;
  } catch {
    return null;
  }
}
const writeDraft = (key: string, v: unknown) => {
  try {
    if (v == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {}
};
const whole = (n: unknown) => Math.max(0, Math.round(Number(n)) || 0);

/**
 * "Log my mark" on a computer: mark a written paper with the mark scheme open beside it.
 * Question by question, the total adds itself; "Just my total" is one number.
 * Half-finished marking is kept on this device, so a reload loses nothing.
 */
export function MarkPanel({
  pkey,
  total,
  questions,
  hint,
  onSave,
  onCancel,
  className,
}: {
  pkey: string;
  total: number | null;
  questions: MarkQuestion[];
  /** "That is a B. 4 more marks for an A.", from the paper's own thresholds. */
  hint: (score: number) => string;
  onSave: (score: number, marked: MarkedQuestion[] | null) => void;
  onCancel: () => void;
  className?: string;
}) {
  const byQuestion = questions.length > 0;
  const [mode, setMode] = useState<"q" | "t">(marksKnown(questions) ? "q" : "t");
  const [got, setGot] = useState<number[][]>(() => questions.map((q) => q.parts.map(() => 0)));
  const [open, setOpen] = useState(0);
  const [typed, setTyped] = useState("");

  // Pick up marking they had started on this paper.
  useEffect(() => {
    const v = readDraft(draftKey(pkey), (x): x is number[][] => Array.isArray(x) && x.length === questions.length && x.every((r, i) => Array.isArray(r) && r.length === questions[i].parts.length));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (v) setGot(v.map((r) => r.map(whole)));
  }, [pkey, questions]);

  const cap = (i: number, j: number) => questions[i].parts[j].marks ?? total ?? 999;
  /** Change one part's mark by a step, or set it outright; works from the latest marks so quick taps all count. */
  const change = (i: number, j: number, to: (now: number) => number) =>
    setGot((prev) => {
      const next = prev.map((r, a) => (a === i ? r.map((x, b) => (b === j ? Math.max(0, Math.min(cap(i, j), Math.round(to(x)) || 0)) : x)) : r));
      writeDraft(draftKey(pkey), next);
      return next;
    });

  const sum = got.flat().reduce((a, b) => a + b, 0);
  const score = mode === "q" ? sum : typed.trim() === "" ? null : Number(typed);
  const over = score != null && total != null && score > total;
  const ok = score != null && Number.isInteger(score) && score >= 0 && !over;

  const save = () => {
    if (!ok || score == null) return;
    const known = mode === "q" && marksKnown(questions);
    writeDraft(draftKey(pkey), null);
    onSave(score, known ? questions.map((q, i) => ({ n: q.n, got: got[i].reduce((a, b) => a + b, 0), of: partsTotal(q)! })) : null);
  };

  const seg = "min-h-10 flex-1 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

  return (
    <form
      className={cn("pc-surface flex flex-col rounded-card", className)}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      aria-label="Log my mark"
    >
      <div className="px-5 pt-5">
        <p className="text-lg font-semibold text-foreground">Log my mark</p>
        <p className="mt-1 text-sm text-muted-foreground">{mode === "q" ? "Read the mark scheme and tap in what you got for each one. The total adds itself." : "Add up your marks with the mark scheme, then type your total."}</p>
        {byQuestion && (
          <div role="group" aria-label="How to enter your mark" className="mt-4 flex gap-0.5 rounded-full bg-white/[0.05] p-1">
            <button type="button" aria-pressed={mode === "q"} onClick={() => setMode("q")} className={cn(seg, mode === "q" ? "bg-white/[0.09] text-foreground" : "text-muted-foreground hover:text-foreground")}>
              Question by question
            </button>
            <button type="button" aria-pressed={mode === "t"} onClick={() => setMode("t")} className={cn(seg, mode === "t" ? "bg-white/[0.09] text-foreground" : "text-muted-foreground hover:text-foreground")}>
              Just my total
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {mode === "q" ? (
          <ul className="space-y-4">
            {questions.map((q, i) => {
              const single = q.parts.length === 1;
              const sub = got[i].reduce((a, b) => a + b, 0);
              const max = partsTotal(q);
              const rows = q.parts.map((p, j) => (
                <div key={j} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 text-sm leading-snug text-muted-foreground">
                    <span className={cn("font-semibold text-foreground", single && "block")}>{single ? q.title : p.label}</span>
                    {single ? (q.topic ?? "") : ` ${p.title}`}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <button type="button" className={round} onClick={() => change(i, j, (x) => x - 1)} disabled={got[i][j] <= 0} aria-label={`One mark less for ${single ? q.title : p.label}`}>
                      −
                    </button>
                    <input
                      id={`mk-${i}-${j}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={cap(i, j)}
                      value={got[i][j]}
                      onChange={(e) => change(i, j, () => Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className={box}
                      aria-label={`Marks for ${single ? q.title : p.label}${p.marks != null ? `, out of ${p.marks}` : ""}`}
                    />
                    <button type="button" className={round} onClick={() => change(i, j, (x) => x + 1)} disabled={got[i][j] >= cap(i, j)} aria-label={`One mark more for ${single ? q.title : p.label}`}>
                      +
                    </button>
                    {p.marks != null && <span className="w-10 text-sm tabular-nums text-faint">of {p.marks}</span>}
                  </span>
                </div>
              ));
              if (single) return <li key={i}>{rows}</li>;
              return (
                <li key={i}>
                  <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex min-h-11 w-full items-center justify-between gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                    <span className="min-w-0 text-base font-semibold leading-snug text-foreground">{q.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-sm tabular-nums text-muted-foreground">
                      {sub}
                      {max != null ? ` of ${max}` : ""}
                      <svg aria-hidden viewBox="0 0 20 20" className={cn("h-4 w-4 text-faint transition-transform duration-200", open === i && "rotate-180")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 8 5 5 5-5" />
                      </svg>
                    </span>
                  </button>
                  {open === i && <div className="mt-2 space-y-3">{rows}</div>}
                </li>
              );
            })}
          </ul>
        ) : (
          <label className="flex items-center gap-3">
            <span className="sr-only">My total mark</span>
            <input
              id="mk-total"
              type="number"
              inputMode="numeric"
              min={0}
              max={total ?? undefined}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="h-16 w-28 rounded-field bg-band-c text-center text-3xl font-bold tabular-nums text-foreground [appearance:textfield] focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            {total != null && <span className="text-lg text-muted-foreground">out of {total}</span>}
          </label>
        )}
      </div>

      <div className="px-5 pb-5">
        <p className="text-4xl font-bold tabular-nums leading-none text-foreground" aria-live="polite">
          {score ?? 0}
          {total != null && <span className="text-lg font-medium text-muted-foreground"> out of {total}</span>}
        </p>
        <p className={cn("mt-2 min-h-6 text-sm font-medium", over ? "text-error-x" : "text-foreground")}>{over ? `The most this paper can get is ${total}.` : ok ? hint(score ?? 0) : ""}</p>
        <button type="submit" className={cn(gold, "mt-4")} disabled={!ok}>
          Save my mark
        </button>
        <button type="button" onClick={onCancel} className="mt-1 min-h-11 w-full rounded-full text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
          Not now
        </button>
      </div>
    </form>
  );
}

const small = "inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold";
/** On the bar the field needs its own shade to show. */
const barBox = cn(box, "bg-white/[0.07]");
const barGold =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-gold px-5 text-sm font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-40";

/**
 * "Log my mark" on a phone: the mark scheme keeps the screen and one bar sits
 * under the thumb. One question at a time, and "Next" turns the mark scheme to
 * the next answer. Where a question's marks aren't certain it asks for the total.
 */
export function MarkBar({
  pkey,
  total,
  questions,
  at,
  onAt,
  hint,
  onSave,
  onCancel,
}: {
  pkey: string;
  total: number | null;
  questions: MarkQuestion[];
  /** Which question is being marked (its place in the list). */
  at: number;
  /** Go to that question's answer. */
  onAt: (i: number) => void;
  hint: (score: number) => string;
  onSave: (score: number, marked: MarkedQuestion[] | null) => void;
  onCancel: () => void;
}) {
  const known = marksKnown(questions);
  const [mode, setMode] = useState<"q" | "t">(known ? "q" : "t");
  const [got, setGot] = useState<number[]>(() => questions.map(() => 0));
  const [typed, setTyped] = useState("");
  const key = `${draftKey(pkey)}-q`;

  useEffect(() => {
    const v = readDraft(key, (x): x is number[] => Array.isArray(x) && x.length === questions.length);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (v) setGot(v.map(whole));
  }, [key, questions.length]);

  const q = questions[at];
  const max = q ? (partsTotal(q) ?? 0) : 0;
  const set = (to: (now: number) => number) =>
    setGot((prev) => {
      const next = prev.map((x, i) => (i === at ? Math.max(0, Math.min(max, whole(to(x)))) : x));
      writeDraft(key, next);
      return next;
    });
  const sum = got.reduce((a, b) => a + b, 0);
  const own = typed.trim() === "" ? null : Number(typed);
  const over = own != null && total != null && own > total;
  const ok = own != null && Number.isInteger(own) && own >= 0 && !over;
  const lastOne = at >= questions.length - 1;

  const save = () => {
    if (mode === "t" && !ok) return;
    writeDraft(key, null);
    if (mode === "q") onSave(sum, questions.map((x, i) => ({ n: x.n, got: got[i], of: partsTotal(x)! })));
    else onSave(own!, null);
  };

  return (
    <form
      aria-label="Log my mark"
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "t" || lastOne) save();
        else onAt(at + 1);
      }}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-hairline-strong bg-band-c px-4 pt-1"
      style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}
    >
      <div className="flex min-h-11 items-center gap-3">
        <p className="text-base font-semibold text-foreground">{mode === "q" ? `Question ${q.n}` : "Your total"}</p>
        <p aria-live="polite" className={cn("min-w-0 flex-1 truncate text-sm tabular-nums", over ? "text-error-x" : "text-muted-foreground")}>
          {mode === "q" ? `${sum} so far` : over ? `The most is ${total}.` : ok ? hint(own!) : ""}
        </p>
        {known && (
          <button type="button" onClick={() => setMode(mode === "q" ? "t" : "q")} className={cn(small, "-mr-2 shrink-0")}>
            {mode === "q" ? "Just my total" : "One by one"}
          </button>
        )}
      </div>
      <div className="flex min-h-14 items-center justify-between gap-2">
        {mode === "q" && at > 0 ? (
          <button type="button" onClick={() => onAt(at - 1)} className={cn(small, "-ml-2")}>
            Back
          </button>
        ) : (
          <button type="button" onClick={onCancel} className={cn(small, "-ml-2")}>
            Not now
          </button>
        )}
        {mode === "q" ? (
          <span className="flex items-center gap-1.5">
            <button type="button" className={round} onClick={() => set((x) => x - 1)} disabled={got[at] <= 0} aria-label={`One mark less for question ${q.n}`}>
              −
            </button>
            <input id="mb-q" type="number" inputMode="numeric" min={0} max={max} value={got[at]} onChange={(e) => set(() => Number(e.target.value))} onFocus={(e) => e.target.select()} className={barBox} aria-label={`Marks for question ${q.n}, out of ${max}`} />
            <button type="button" className={round} onClick={() => set((x) => x + 1)} disabled={got[at] >= max} aria-label={`One mark more for question ${q.n}`}>
              +
            </button>
            <span className="whitespace-nowrap pl-0.5 text-sm tabular-nums text-muted-foreground">of {max}</span>
          </span>
        ) : (
          <label className="flex items-center gap-2 text-sm tabular-nums text-muted-foreground">
            <span className="sr-only">My total mark</span>
            <input id="mb-t" type="number" inputMode="numeric" min={0} max={total ?? undefined} value={typed} onChange={(e) => setTyped(e.target.value)} className={cn(barBox, "w-16")} />
            {total != null && `of ${total}`}
          </label>
        )}
        {mode === "t" || lastOne ? (
          <button type="submit" className={barGold} disabled={mode === "t" && !ok}>
            Save
            <span className="sr-only"> my mark</span>
          </button>
        ) : (
          <button type="submit" className={cn(round, "w-auto px-4 text-sm font-semibold pointer-coarse:w-auto")}>
            Next
          </button>
        )}
      </div>
    </form>
  );
}
