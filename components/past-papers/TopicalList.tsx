"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PageQuestion } from "@/lib/topical";
import { cn } from "@/lib/cn";
import type { Reason } from "@/lib/mcq-practice";
import { recordAnswers, unrecord, useNight, useProgress } from "./progress";
import { NightToggle } from "./Bits";
import { PaperPicture } from "./Crop";
import { McqText, OnThePaper } from "./McqText";
import { MarkSchemePages } from "./MarkSchemePages";

/** Other pages take it from here. */
export { Crop } from "./Crop";

/** A quiet drop-down that fits a phone. */
const SELECT =
  "h-11 min-w-0 flex-1 appearance-none rounded-full border border-hairline-strong bg-card pl-4 pr-4 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold sm:flex-none sm:pr-6";


function McqCard({ q, night, reason, onAnswer }: { q: PageQuestion; night: boolean; reason?: Reason; onAnswer: () => void }) {
  // The first pick is the one recorded. After a wrong one the other letters
  // stay live until the right one is found.
  const [pick, setPick] = useState<string | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const solved = !!pick && (pick === q.a || (!!q.a && extra.includes(q.a)));
  const wrong = [...(pick ? [pick] : []), ...extra].filter((l) => l !== q.a);
  const alt = `Question ${q.n} from ${q.c}`;
  const answer = (L: string) => {
    onAnswer();
    if (!pick) {
      setPick(L);
      recordAnswers([{ id: q.id, right: L === q.a }]);
      return;
    }
    if (solved || L === pick || extra.includes(L)) return;
    setExtra([...extra, L]);
  };
  return (
    <>
      {q.text ? (
        <McqText text={q.text} n={q.n} correct={q.a} wrong={wrong} out={solved} onPick={answer} />
      ) : (
        <>
          <PaperPicture segs={q.segs.slice(0, 1)} night={night} alt={alt} className="rounded-field" />
          <div role="group" aria-label="Your answer" className="mt-3 grid grid-cols-4 gap-2">
            {["A", "B", "C", "D"].map((L) => {
              const right = L === q.a;
              const missed = wrong.includes(L);
              const live = !solved && !missed;
              return (
                <button
                  key={L}
                  type="button"
                  disabled={!live}
                  onClick={() => answer(L)}
                  aria-label={`Answer ${L}${right && solved ? ", correct" : missed ? ", wrong" : ""}`}
                  className={cn(
                    "flex h-12 items-center justify-center rounded-field border text-lg font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                    live && "border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]",
                    solved && right && "border-success bg-success-soft text-success",
                    missed && "border-error/60 text-error line-through decoration-2",
                    solved && !right && !missed && "border-hairline text-faint",
                  )}
                >
                  {L}
                </button>
              );
            })}
          </div>
        </>
      )}
      <p aria-live="polite" className={cn("text-sm", pick && "mt-3")}>
        {pick &&
          (pick === q.a ? (
            <span className="text-success">Right.</span>
          ) : solved ? (
            <span className="text-success">That&apos;s it, {q.a}.</span>
          ) : (
            <span className="text-foreground">{extra.length ? "Not that one either. Keep going." : "Not quite. Try another one."}</span>
          ))}
      </p>
      <div aria-live="polite">
        {pick && reason && (
          <div className="mt-2 max-w-[60ch] space-y-3 text-base leading-relaxed text-body">
            {solved && <p>{reason.why}</p>}
            {wrong.map((l) =>
              reason.not[l] ? (
                <p key={l} className="text-muted-foreground">
                  <strong className="font-semibold text-foreground">Why not {l}:</strong> {reason.not[l]}
                </p>
              ) : null,
            )}
            {solved && (
              <p className="text-foreground">
                <strong className="font-semibold">Remember:</strong> {reason.rule}
              </p>
            )}
          </div>
        )}
      </div>
      {q.text && <OnThePaper seg={q.segs[0]} night={night} alt={alt} className="mt-2" />}
    </>
  );
}

/** How a written answer went, once they have checked it. A second tap on the same choice takes it back. */
type Verdict = "got" | "missed" | null;

function WrittenCard({ q, night, verdict, onVerdict }: { q: PageQuestion; night: boolean; verdict: Verdict; onVerdict: (v: Verdict) => void }) {
  const [open, setOpen] = useState(false);
  const box = `scheme-${questionAnchor(q.id)}`;
  return (
    <>
      <PaperPicture segs={q.segs} night={night} alt={`Question ${q.n} from ${q.c}`} className="rounded-field" />
      {q.about && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{q.about}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {q.worked && (
          <Link prefetch={false} href={q.worked} className={cn(inText, "inline-flex min-h-11 items-center")}>
            Worked answer, step by step
          </Link>
        )}
        {q.scheme ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={box}
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 font-semibold text-foreground transition-[background-color,border-color] duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {open ? "Hide the mark scheme" : "Show the mark scheme"}
          </button>
        ) : (
          <Link prefetch={false} href={`${q.href}#ms${q.ms ? `-${q.ms}` : ""}`} className={cn(inText, "inline-flex min-h-11 items-center")}>
            Open the mark scheme
          </Link>
        )}
        <Link prefetch={false} href={q.href} className="inline-flex min-h-11 items-center font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          Whole paper
        </Link>
      </div>
      <div id={box}>{open && q.scheme && <div className="mt-4"><MarkSchemePages scheme={q.scheme} n={q.n} night={night} /></div>}</div>
      {/* Nothing to say until they have seen the answers. */}
      {(open || !q.scheme || verdict) && (
        <div role="group" aria-label={`How did question ${q.n} go?`} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="w-full text-muted-foreground sm:mr-1 sm:w-auto">How did it go?</span>
          {(["got", "missed"] as const).map((v) => {
            const on = verdict === v;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                onClick={() => onVerdict(on ? null : v)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                  !on && "border-hairline-strong text-muted-foreground hover:border-white/25 hover:text-foreground",
                  on && v === "got" && "border-success bg-success-soft text-success",
                  on && v === "missed" && "border-white/25 bg-white/[0.09] text-foreground",
                )}
              >
                {v === "got" ? "Got it" : "Missed some"}
                {on && v === "got" && <Tick />}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

const inText = "font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** "w25_13-11": where a question sits on its topic page. Links from the Progress page use it too. */
export const questionAnchor = (id: string) => `q-${id.slice(5).replace("#", "-")}`;

function Tick() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4.5 10.5 3.6 3.6 7.4-8.2" />
    </svg>
  );
}

export type Kind = "all" | "mcq" | "written";

const SERIES: Record<string, string> = { m: "Feb/March", s: "May/June", w: "Oct/Nov" };

/**
 * Every past paper question on one topic. Multiple choice can be answered
 * right here, with the reason where one is written (`why`, which TopicTen
 * fetches on the first answer); a written question opens its mark scheme
 * underneath, and the student says how it went.
 * Filters: question type and year.
 */
export function TopicalList({
  questions,
  hasMcq,
  hasWritten,
  why,
  onAnswer,
  onTry,
  kind,
  setKind,
  place,
  nextTopic,
}: {
  questions: PageQuestion[];
  hasMcq: boolean;
  hasWritten: boolean;
  why: Map<string, Reason> | null;
  onAnswer: () => void;
  /** A written question was marked. */
  onTry: () => void;
  kind: Kind;
  setKind: (k: Kind) => void;
  /** They have been here before: say how far they got. Decided once, so nothing jumps while they answer. */
  place: boolean;
  nextTopic?: { href: string; name: string };
}) {
  const { seen, wrong } = useProgress();
  const [night] = useNight();
  const [year, setYear] = useState<number | null>(null);
  const [limit, setLimit] = useState(12);
  const [target, setTarget] = useState<string | null>(null);

  /** Brings one question on to the screen, whatever the filters and the length of the list. */
  const reveal = useCallback(
    (id: string) => {
      setKind("all");
      setYear(null);
      setLimit((l) => Math.max(l, questions.findIndex((q) => q.id === id) + 1));
      setTarget(id);
    },
    [questions, setKind],
  );
  useEffect(() => {
    if (!target) return;
    // After the browser has put back its own scroll position.
    const t = setTimeout(() => {
      const el = document.getElementById(questionAnchor(target));
      el?.scrollIntoView({ block: "start" });
      el?.focus({ preventScroll: true });
      setTarget(null);
    }, 60);
    return () => clearTimeout(t);
  }, [target]);

  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("paper");
    /* eslint-disable react-hooks/set-state-in-effect */
    if (k === "mcq" || k === "written") setKind(k);
    // Back from a paper: the questions they had opened up and the year they picked are still there.
    try {
      const v = JSON.parse(sessionStorage.getItem(`ht-pp-topic-${window.location.pathname}`) ?? "null");
      if (v && typeof v.limit === "number" && v.limit > 12) setLimit(Math.min(v.limit, 600));
      if (v && typeof v.year === "number" && questions.some((q) => q.y === v.year)) setYear(v.year);
    } catch {}
    // From the Progress page: straight to the question they missed.
    const asked = questions.find((q) => `#${questionAnchor(q.id)}` === window.location.hash);
    if (asked) reveal(asked.id);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [questions, setKind, reveal]);

  const remember = (next: { limit?: number; year?: number | null }) => {
    try {
      sessionStorage.setItem(`ht-pp-topic-${window.location.pathname}`, JSON.stringify({ limit, year, ...next }));
    } catch {}
  };

  const years = useMemo(() => [...new Set(questions.map((q) => q.y))].sort((a, b) => b - a), [questions]);
  // The same question is often printed in two or three papers: doing one copy ticks them all.
  const doneSame = useMemo(() => new Set(questions.filter((q) => q.same && seen[q.id]).map((q) => q.same)), [questions, seen]);
  const done = (q: PageQuestion) => !!seen[q.id] || (!!q.same && doneSame.has(q.same));
  const doneCount = place ? questions.filter(done).length : 0;
  const nextOne = place ? questions.find((q) => !done(q)) : undefined;
  const shown = questions.filter((q) => (kind === "all" || q.kind === kind) && (!year || q.y === year));

  return (
    <div>
      {doneCount > 0 && (
        <p className="mb-2 flex flex-wrap items-center gap-x-3 text-base text-muted-foreground">
          <span className="tabular-nums">{nextOne ? `${doneCount} of ${questions.length} done.` : questions.length === 1 ? "Done." : `All ${questions.length} done.`}</span>
          {nextOne ? (
            <button type="button" onClick={() => reveal(nextOne.id)} className={cn(inText, "min-h-11")}>
              Go to the next one
            </button>
          ) : (
            nextTopic && (
              <Link prefetch={false} href={nextTopic.href} className={cn(inText, "inline-flex min-h-11 items-center")}>
                Next topic: {nextTopic.name}
              </Link>
            )
          )}
        </p>
      )}
      <div className="sticky top-0 z-30 -mx-5 flex items-center gap-2 border-b border-hairline bg-band-a px-5 py-3 min-[900px]:top-[96px]">
        {hasMcq && hasWritten && (
          <>
            <label className="sr-only" htmlFor="t-kind">Question type</label>
            <select id="t-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={SELECT}>
              <option value="all">All questions</option>
              <option value="mcq">Multiple choice</option>
              <option value="written">Written</option>
            </select>
          </>
        )}
        <label className="sr-only" htmlFor="t-year">Year</label>
        <select id="t-year" value={year ?? ""} onChange={(e) => {
            const y = Number(e.target.value) || null;
            setYear(y);
            remember({ year: y });
          }} className={SELECT}>
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <span className="ml-auto shrink-0">
          <NightToggle />
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="pc-surface mt-8 rounded-tile p-5 text-base text-muted-foreground">No questions for that mix. Try another year.</p>
      ) : (
        <ol className="mt-6 space-y-6">
          {shown.slice(0, limit).map((q) => (
            <li key={q.id} id={questionAnchor(q.id)} tabIndex={-1} className="pc-surface scroll-mt-[168px] rounded-card p-4 outline-none sm:scroll-mt-[180px] sm:p-5">
              <p className="mb-3 flex flex-wrap items-center justify-between gap-x-3 text-sm">
                <Link prefetch={false} href={q.href} className="inline-flex min-h-11 items-center font-semibold tabular-nums text-foreground transition-colors duration-150 hover:text-muted-foreground">
                  {q.c}, question {q.n}
                </Link>
                <span className="inline-flex items-center gap-2 tabular-nums text-faint">
                  {q.kind === "mcq" ? "Multiple choice" : `Paper ${q.num}`}, {SERIES[q.s]} {q.y}
                  {done(q) && (
                    <span className="text-success">
                      <Tick />
                      <span className="sr-only">Done</span>
                    </span>
                  )}
                </span>
              </p>
              {q.kind === "mcq" ? <McqCard q={q} night={night} reason={why?.get(q.id)} onAnswer={onAnswer} /> : (
                <WrittenCard
                  q={q}
                  night={night}
                  verdict={!seen[q.id] ? null : wrong[q.id] ? "missed" : "got"}
                  onVerdict={(v) => {
                    if (!v) return unrecord(q.id);
                    recordAnswers([{ id: q.id, right: v === "got" }]);
                    onTry();
                  }}
                />
              )}
            </li>
          ))}
        </ol>
      )}
      {shown.length > limit && (
        <div className="mt-8 flex justify-center">
          <button type="button" onClick={() => {
            setLimit(limit + 12);
            remember({ limit: limit + 12 });
          }} className="inline-flex min-h-12 items-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Show more questions
          </button>
        </div>
      )}
    </div>
  );
}
