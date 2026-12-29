"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { GuideQuestion } from "@/lib/paper-guide";
import { paperImgSrc } from "@/lib/paper-files";
import { PaperPicture, quietButton } from "./Crop";

const gold =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-8 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const step =
  "inline-flex min-h-14 min-w-12 items-center justify-center rounded-full text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-0";

/** The paper's bold is typed as **not**; a number such as $12 100 never breaks over two lines. */
const words = (s: string): ReactNode[] =>
  s
    .replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0")
    .split(/\*\*(.+?)\*\*/g)
    .map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x));

/** Cambridge removed it, or gives everyone the mark: nothing to answer. */
const settled = (k: string) => k === "-" || k === "*";

/**
 * A whole multiple choice paper on a phone, one question at a time: the real
 * question, four letters under the thumb, and nothing about right or wrong
 * until "Mark it". The answers live in PaperView and stay on this device.
 */
export function McqRun({
  qs,
  keyStr,
  answers,
  code,
  night,
  clock,
  onAnswer,
  onMark,
  onClose,
}: {
  qs: GuideQuestion[];
  keyStr: string;
  answers: string[];
  code: string;
  night: boolean;
  /** The time and its Pause button, when it is timed. */
  clock: ReactNode;
  onAnswer: (i: number, letter: string) => void;
  onMark: () => void;
  onClose: () => void;
}) {
  const last = qs.length;
  // Where they stopped: the first question with no answer yet, or the end.
  const [at, setAt] = useState(() => {
    const i = [...keyStr].findIndex((k, j) => !settled(k) && !answers[j]);
    return { i: i < 0 ? last : i, back: false };
  });
  const [page, setPage] = useState(false);
  const big = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  const { i } = at;
  const q = qs[i];

  /** Only the blanks are left (they have been to the end, now or last time): Next goes to the next blank one, then to the end. */
  const [filling, setFilling] = useState(() => answers.some((a, j) => !!a && j > at.i));
  const go = (to: number) => {
    clearTimeout(wait.current);
    if (to >= last) setFilling(true);
    setPage(false);
    setAt({ i: Math.max(0, Math.min(last, to)), back: to < i });
  };

  const onward = () => {
    const blank = filling ? [...keyStr].findIndex((x, j) => j > i && !settled(x) && !answers[j]) : i + 1;
    go(blank < 0 ? last : blank);
  };

  // One page picture holds three or four questions: fetch the next one a question early.
  const ahead = qs[i + 1]?.seg?.img;
  useEffect(() => {
    if (ahead) new Image().src = paperImgSrc(ahead, 0);
  }, [ahead]);

  const blank = [...keyStr].flatMap((k, j) => (!settled(k) && !answers[j] ? [j] : []));
  const k = keyStr[i];
  const alt = q ? `Question ${q.n} from ${code}` : "";
  const see = (
    <button type="button" onClick={() => setPage(!page)} className={cn(quietButton, "mt-1")}>
      {page ? "Back to the question" : "See the page"}
    </button>
  );

  return (
    <section aria-label="Answer the paper" className="-mx-4 flex h-[calc(100dvh-var(--app-dock,0px))] min-h-[420px] flex-col bg-band-c">
      <div className="flex min-h-14 shrink-0 items-center gap-1 pl-4 pr-1">
        <p aria-live="polite" className="mr-auto text-base font-semibold tabular-nums text-foreground">
          {q ? `Question ${q.n} of ${last}` : "Ready to mark"}
        </p>
        {clock}
        <button type="button" onClick={onClose} aria-label="Close. Your answers are kept." className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
          <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M5 5l10 10M15 5 5 15" />
          </svg>
        </button>
      </div>

      <div key={i} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="pp-slide pb-4" style={{ "--pp-from": at.back ? "-28px" : "28px" } as CSSProperties}>
          {!q ? (
            <div className="px-6 pt-[14dvh] text-center">
              {blank.length ? (
                <>
                  <p className="text-xl font-semibold text-foreground">{`You left ${blank.length} blank`}</p>
                  <p className="mt-2 text-base text-muted-foreground">Tap one to go back to it.</p>
                  <ul className="mx-auto mt-5 flex max-w-[300px] flex-wrap justify-center gap-2">
                    {blank.map((j) => (
                      <li key={j}>
                        <button type="button" onClick={() => go(j)} aria-label={`Question ${j + 1}`} className="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.07] text-base font-semibold tabular-nums text-foreground transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                          {j + 1}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-xl font-semibold text-foreground">{`All ${last} answered`}</p>
              )}
              <button type="button" onClick={onMark} className={cn(gold, "mt-8")}>
                Mark it
              </button>
            </div>
          ) : page ? (
            <div>
              <PaperPicture segs={[{ ...q.seg!, t: 0, b: 1 }]} night={night} alt={`The page with question ${q.n}, ${code}`} sticky={big} extra={see} className="[&+div]:px-4" />
            </div>
          ) : q.text ? (
            <div className="px-4 pt-2">
              <p className="whitespace-pre-line text-[18px] leading-relaxed text-foreground">{words(q.text.stem)}</p>
              <ul className="mt-4">
                {q.text.options.map((o, j) => {
                  const L = "ABCD"[j];
                  return (
                    <li key={L}>
                      <button
                        type="button"
                        disabled={settled(k)}
                        onClick={() => answer(L)}
                        aria-label={`Answer ${L}: ${o}`}
                        className={cn("flex min-h-12 w-full gap-4 rounded-field py-2.5 text-left text-[17px] leading-snug transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold", answers[i] === L ? "text-foreground" : "text-body")}
                      >
                        <span className={cn("w-4 shrink-0 font-bold", answers[i] === L ? "text-foreground" : "text-muted-foreground")}>{L}</span>
                        <span className="whitespace-pre-line">{words(o)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {see}
            </div>
          ) : (
            <PaperPicture segs={[q.seg!]} night={night} alt={alt} sticky={big} extra={see} className="[&+div]:px-4" />
          )}
        </div>
      </div>

      <div className="flex min-h-[84px] shrink-0 items-center justify-between gap-1 px-3 pt-2" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className={step}>
          Back
        </button>
        {q && settled(k) && <p className="px-2 text-center text-sm text-muted-foreground">{k === "-" ? "Cambridge removed this one." : "Everyone gets this mark."}</p>}
        {q && !settled(k) && (
          <div role="radiogroup" aria-label={`Your answer to question ${q.n}`} className="flex gap-2">
            {["A", "B", "C", "D"].map((L) => {
              const on = answers[i] === L;
              return (
                <button
                  key={L}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => answer(L)}
                  className={cn(
                    "flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold transition-colors duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold max-[359px]:h-12 max-[359px]:w-12",
                    // A shaded answer reads like pencil on the sheet: off white, not gold.
                    on ? "bg-body text-band-b" : "bg-white/[0.08] text-foreground",
                  )}
                >
                  {L}
                </button>
              );
            })}
          </div>
        )}
        {q ? (
          <button type="button" onClick={onward} className={step}>
            {answers[i] || settled(k) ? "Next" : "Skip"}
          </button>
        ) : (
          <span className="min-w-12" />
        )}
      </div>
    </section>
  );

  /** Shades the letter, lets them see it, then moves on. A second tap in that moment changes the letter. */
  function answer(L: string) {
    onAnswer(i, L);
    clearTimeout(wait.current);
    wait.current = setTimeout(onward, 250);
  }
}
