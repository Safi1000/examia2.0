"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** One question to mark. `marks` is null when the paper's data doesn't say how many it carries. */
export interface MarkQuestion {
  title: string;
  /** The topic page with more questions like this one, when the question is tagged. */
  topic?: { name: string; href: string } | null;
  parts: Array<{ label: string; title: string; marks: number | null }>;
}
/** The part that cost the most marks, shown with the result. */
export interface MarkLost {
  name: string;
  lost: number;
  topic?: { name: string; href: string } | null;
}

const gold =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-5 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-40";
const round =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-lg leading-none text-foreground transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-30 disabled:hover:bg-white/[0.07] pointer-coarse:h-11 pointer-coarse:w-11";
const box =
  "h-10 w-12 rounded-field bg-band-c text-center text-base font-semibold tabular-nums text-foreground [appearance:textfield] focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold pointer-coarse:h-11 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

const draftKey = (k: string) => `ht-pp-marking-${k}`;

/**
 * "Log my mark": mark a written paper with the mark scheme open beside it.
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
  onSave: (score: number, lost: MarkLost | null) => void;
  onCancel: () => void;
  className?: string;
}) {
  const byQuestion = questions.length > 0;
  const [mode, setMode] = useState<"q" | "t">(byQuestion ? "q" : "t");
  const [got, setGot] = useState<number[][]>(() => questions.map((q) => q.parts.map(() => 0)));
  const [open, setOpen] = useState(0);
  const [typed, setTyped] = useState("");

  // Pick up marking they had started on this paper.
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(draftKey(pkey)) ?? "null") as number[][] | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(v) && v.length === questions.length && v.every((r, i) => Array.isArray(r) && r.length === questions[i].parts.length)) setGot(v.map((r) => r.map((n) => Math.max(0, Math.round(Number(n)) || 0))));
    } catch {}
  }, [pkey, questions]);

  const cap = (i: number, j: number) => questions[i].parts[j].marks ?? total ?? 999;
  /** Change one part's mark by a step, or set it outright; works from the latest marks so quick taps all count. */
  const change = (i: number, j: number, to: (now: number) => number) =>
    setGot((prev) => {
      const next = prev.map((r, a) => (a === i ? r.map((x, b) => (b === j ? Math.max(0, Math.min(cap(i, j), Math.round(to(x)) || 0)) : x)) : r));
      try {
        localStorage.setItem(draftKey(pkey), JSON.stringify(next));
      } catch {}
      return next;
    });

  const sum = got.flat().reduce((a, b) => a + b, 0);
  const score = mode === "q" ? sum : typed.trim() === "" ? null : Number(typed);
  const over = score != null && total != null && score > total;
  const ok = score != null && Number.isInteger(score) && score >= 0 && !over;

  const save = () => {
    if (!ok || score == null) return;
    let lost: MarkLost | null = null;
    if (mode === "q") {
      questions.forEach((q, i) =>
        q.parts.forEach((p, j) => {
          if (p.marks == null) return;
          const d = p.marks - got[i][j];
          if (d > 0 && (!lost || d > lost.lost)) lost = { name: q.parts.length > 1 ? `${p.label} ${p.title}`.trim() : q.title, lost: d, topic: q.topic };
        }),
      );
    }
    try {
      localStorage.removeItem(draftKey(pkey));
    } catch {}
    onSave(score, lost);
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
              const max = q.parts.every((p) => p.marks != null) ? q.parts.reduce((a, p) => a + (p.marks ?? 0), 0) : null;
              const rows = q.parts.map((p, j) => (
                <div key={j} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 text-sm leading-snug text-muted-foreground">
                    <span className={cn("font-semibold text-foreground", single && "block")}>{single ? q.title : p.label}</span>
                    {single ? (q.topic?.name ?? "") : ` ${p.title}`}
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
