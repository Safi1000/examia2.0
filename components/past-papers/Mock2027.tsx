"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { OnThePaper, McqText } from "@/components/past-papers/McqText";
import { QUESTIONS, freshPlace, readPlace, savePlace, useBlocked, usePlace, type Place } from "@/components/past-papers/mock-store";
import { recordAnswers, useNight, useProgress } from "@/components/past-papers/progress";
import { goldAction, inlineLink, quietAction, seg, segGroup, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import type { MockLevel, MockQuestion, MockTopic } from "@/lib/mocks-2027";

const LETTERS = ["A", "B", "C", "D"];

export interface MockProps {
  id: string;
  minutes: number;
  questions: MockQuestion[];
  /** Syllabus point → its name and its practice page for each level. */
  topics: Record<string, MockTopic>;
  /** Main topic number → name. */
  main: Record<string, string>;
  levels: MockLevel[];
  /** What an A needed on the old papers, in percent. */
  gradeA: [number, number] | null;
  next: { href: string; name: string } | null;
  /** Where to read about a new topic that has no past questions. */
  read?: { href: string; label: string };
}

/** The paper's bold ("**not**"), and numbers such as 12 100 kept on one line. The same rules as McqText. */
function Words({ children }: { children: string }) {
  const parts = children.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0").split(/\*\*(.+?)\*\*/g);
  return (
    <span className="whitespace-pre-line">
      {parts.map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
    </span>
  );
}

const timeWords = (s: number) => (s >= 120 ? `${Math.ceil(s / 60)} minutes left` : s > 60 ? "2 minutes left" : s > 0 ? "Last minute" : "Time is up");

/** Counts down by the real time, so a slow or sleeping tab cannot stretch the paper. Only this line redraws each second. */
function Clock({ from, onSecond }: { from: number; onSecond: (left: number) => void }) {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    const end = Date.now() + from * 1000;
    const timer = setInterval(() => {
      const now = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(now);
      onSecond(now);
      if (!now) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [from, onSecond]);
  return (
    <p role="timer" className={cn("shrink-0 text-sm tabular-nums", left <= 300 ? "font-semibold text-foreground" : "text-muted-foreground")}>
      {timeWords(left)}
    </p>
  );
}

/** One Paper 1 mock: start, 40 questions with nothing given away, then the score and every reason. */
export function Mock2027(props: MockProps) {
  const { id, minutes, questions } = props;
  const place = usePlace(id);
  const blocked = useBlocked();
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [asking, setAsking] = useState(false);

  // A new step starts at the top of the card, and a screen reader reads its heading.
  const step = !place ? "start" : place.done ? "done" : place.left === 0 ? "up" : asking ? "ask" : `q${place.i}`;
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const top = box.current?.getBoundingClientRect().top ?? 0;
    if (top < 72 || top > window.innerHeight * 0.3) box.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  // The WhatsApp circle would sit over an answer (app/globals.css): away until the mock is marked, after a reload too.
  const sitting = !!place && !place.done;
  useEffect(() => {
    const html = document.documentElement.classList;
    html.toggle("pp-practice", sitting);
    return () => html.remove("pp-practice");
  }, [sitting]);

  const go = (to: Place | null) => {
    moved.current = true;
    setAsking(false);
    savePlace(id, to);
  };
  const start = (left: number | null) => {
    track("mock_start", { mock: id });
    go(freshPlace(left));
  };
  const mark = () => {
    const now = readPlace(id);
    if (!now || now.done) return;
    // The questions I wrote have no past paper id, so they stay out of the mistakes list.
    recordAnswers(questions.flatMap((q, k) => (q.id ? [{ id: q.id, right: now.a[k] === q.correct }] : [])));
    track("mock_done", { mock: id });
    go({ ...now, done: true });
  };

  let body: ReactNode;
  if (!place) {
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-bold text-foreground outline-none">
          40 questions. {minutes} minutes. Marked at the end.
        </h2>
        <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-body">Your answers stay on this device. If you close the page, the clock stops and your place is kept.</p>
        {/* Until the browser says whether a mock is already under way, the buttons wait: a tap must not wipe it. */}
        <div className={cn("mt-6 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-6", place === undefined && "invisible")}>
          <button type="button" onClick={() => start(minutes * 60)} className={cn(goldAction, "w-full sm:w-auto")}>
            Start the clock
          </button>
          <button type="button" onClick={() => start(null)} className={cn(textAction, "text-base")}>
            Do it without a clock
          </button>
        </div>
      </>
    );
  } else if (place.done) {
    body = <Result {...props} place={place} heading={heading} again={() => go(null)} />;
  } else if (place.left === 0) {
    body = (
      <Pause heading={heading} title="Time is up" text="Mark it now, or finish the rest without the clock.">
        <button type="button" onClick={mark} className={goldAction}>
          Mark my paper
        </button>
        <button type="button" onClick={() => go({ ...place, left: null })} className={quietAction}>
          Finish without the clock
        </button>
      </Pause>
    );
  } else {
    body = <Paper key={id} id={id} questions={questions} place={place} heading={heading} asking={asking} go={go} mark={mark} ask={() => {
      moved.current = true;
      setAsking(true);
    }} />;
  }

  return (
    <div ref={box} className="scroll-mt-24">
      <div className="pc-surface rounded-card p-5 sm:p-7">{body}</div>
      {blocked && place && !place.done && <p className="mt-3 px-1 text-sm text-muted-foreground">Your place is not saved in this browser.</p>}
    </div>
  );
}

type Heading = React.RefObject<HTMLHeadingElement | null>;

/** A stop between questions: time is up, or some answers are blank. */
function Pause({ heading, title, text, children }: { heading: Heading; title: string; text: string; children: ReactNode }) {
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold text-foreground outline-none">
        {title}
      </h2>
      <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-body">{text}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">{children}</div>
    </>
  );
}

/** The exam itself: one question at a time, answers can be changed until it is marked. */
function Paper({ id, questions, place, heading, asking, go, mark, ask }: { id: string; questions: MockQuestion[]; place: Place; heading: Heading; asking: boolean; go: (to: Place) => void; mark: () => void; ask: () => void }) {
  const [all, setAll] = useState(false);
  // The clock runs on its own; the time is written down with every answer, every ten seconds and on leaving.
  const [from] = useState(place.left);
  const left = useRef(place.left);
  const keep = useCallback(() => {
    const now = readPlace(id);
    if (now && !now.done && now.left !== null && left.current !== null) savePlace(id, { ...now, left: left.current });
  }, [id]);
  const second = useCallback(
    (s: number) => {
      left.current = s;
      if (s % 10 === 0) keep();
    },
    [keep],
  );
  useEffect(() => {
    window.addEventListener("pagehide", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      keep();
    };
  }, [keep]);

  const q = questions[place.i];
  const now = (change: Partial<Place>): Place => ({ ...place, left: place.left === null ? null : left.current, ...change });
  const to = (i: number) => go(now({ i }));
  const blanks = [...place.a].filter((l) => l === ".").length;
  const last = place.i === QUESTIONS - 1;
  const finish = () => (blanks ? ask() : mark());

  return (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold tabular-nums leading-snug text-foreground outline-none">
          {asking ? (blanks === 1 ? "1 question is blank" : `${blanks} questions are blank`) : `Question ${place.i + 1} of ${QUESTIONS}`}
        </h2>
        {place.left !== null && from !== null && <Clock from={from} onSecond={second} />}
      </div>

      {asking ? (
        <>
          <p className="mt-3 text-base leading-relaxed text-body">A wrong answer costs nothing in Paper 1, so a guess is better than a blank.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => to(place.a.indexOf("."))} className={goldAction}>
              Go to the first blank
            </button>
            <button type="button" onClick={mark} className={quietAction}>
              Mark it anyway
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-foreground">
            <Words>{q.text.stem}</Words>
          </p>
          <div role="group" aria-label={`Your answer to question ${place.i + 1}`} className="mt-4 space-y-2">
            {q.text.options.map((option, k) => {
              const on = place.a[place.i] === LETTERS[k];
              return (
                <button
                  key={LETTERS[k]}
                  type="button"
                  aria-pressed={on}
                  onClick={() => savePlace(id, now({ a: place.a.slice(0, place.i) + LETTERS[k] + place.a.slice(place.i + 1) }))}
                  className={cn(
                    "flex min-h-12 w-full items-start gap-3 rounded-field border px-4 py-3 text-left text-[17px] leading-snug text-foreground transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                    on ? "border-transparent bg-white/[0.12] shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.6)]" : "border-white/[0.16] bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.05]",
                  )}
                >
                  <span className="w-4 shrink-0 font-bold">
                    <span className="sr-only">Answer </span>
                    {LETTERS[k]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <Words>{option}</Words>
                  </span>
                </button>
              );
            })}
          </div>
          {q.mine && <Mine />}
          <div className="mt-6 flex items-center gap-3">
            {place.i > 0 && (
              <button type="button" onClick={() => to(place.i - 1)} className={quietAction}>
                Back
              </button>
            )}
            <button type="button" onClick={() => (last ? finish() : to(place.i + 1))} className={cn(goldAction, "flex-1 sm:min-w-40 sm:flex-none")}>
              {last ? "Mark my paper" : "Next"}
            </button>
          </div>
        </>
      )}

      <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(textAction, "mt-4")}>
        {all ? "Hide the question list" : "See all 40 questions"}
      </button>
      {all && (
        <div className="mt-2">
          <p className="text-sm text-muted-foreground">
            {blanks ? `${QUESTIONS - blanks} answered, ${blanks} left. ` : "All 40 answered. "}
            Tap a number to go to it.
          </p>
          <ol className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-10">
            {questions.map((_, k) => {
              const filled = place.a[k] !== ".";
              return (
                <li key={k}>
                  <button
                    type="button"
                    aria-label={`Question ${k + 1}, ${filled ? `answered ${place.a[k]}` : "blank"}`}
                    aria-current={!asking && k === place.i ? "step" : undefined}
                    onClick={() => to(k)}
                    className={cn(
                      "flex h-11 w-full items-center justify-center rounded-field border text-sm font-semibold tabular-nums transition-colors duration-150 hover:border-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                      filled ? "border-transparent bg-white/[0.14] text-foreground" : "border-hairline-strong text-muted-foreground",
                      !asking && k === place.i && "text-foreground shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.6)]",
                    )}
                  >
                    {k + 1}
                  </button>
                </li>
              );
            })}
          </ol>
          {!asking && !last && (
            <button type="button" onClick={finish} className={cn(quietAction, "mt-5")}>
              Mark my paper now
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** Said beside every question that is not from a Cambridge paper. */
function Mine({ children }: { children?: ReactNode }) {
  return <p className="mt-4 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">I wrote this question. It is not from a Cambridge paper. {children}</p>;
}

const link = "inline-flex min-h-11 items-center text-base";

/** The score, the two topics to look at first, then every question with its reason. */
function Result({ questions, topics, main, levels, gradeA, next, read, place, heading, again }: MockProps & { place: Place; heading: Heading; again: () => void }) {
  const right = questions.map((q, k) => place.a[k] === q.correct);
  const score = right.filter(Boolean).length;
  const missed = questions.flatMap((_, k) => (right[k] ? [] : [k]));
  // The level whose papers this device opened last. IGCSE when it does not know.
  const { recent } = useProgress();
  const seen = recent.map((r) => levels.findIndex((l) => r.u.startsWith(`/past-papers/${l.slug}/`))).find((k) => k >= 0) ?? 1;
  const hrefOf = (sub: string) => topics[sub]?.hrefs[seen] ?? topics[sub]?.hrefs.find(Boolean) ?? null;

  const lost = Object.entries(main)
    .map(([num, name]) => {
      const of = questions.flatMap((q, k) => (q.sub.split(".")[0] === num ? [k] : []));
      const wrong = of.filter((k) => !right[k]);
      const misses = (s: string) => wrong.filter((k) => questions[k].sub === s).length;
      // At most three points per topic, the ones that cost the most.
      const subs = [...new Set(wrong.map((k) => questions[k].sub))].sort((a, b) => misses(b) - misses(a)).slice(0, 3);
      return { num, name, of: of.length, wrong: wrong.length, subs };
    })
    .filter((t) => t.wrong)
    .sort((a, b) => b.wrong - a.wrong || b.wrong / b.of - a.wrong / a.of || Number(a.num) - Number(b.num))
    .slice(0, 2);

  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="text-3xl font-bold tabular-nums text-foreground outline-none">
        {score} out of {QUESTIONS}
      </h2>
      <p className="mt-3 max-w-[58ch] text-base leading-relaxed text-body">
        That is {Math.round((100 * score) / QUESTIONS)}%.{gradeA && ` There are no grade marks for 2027 yet. From 2022 to 2026, an A on Paper 1 needed between ${gradeA[0]}% and ${gradeA[1]}%, depending on the paper.`}
      </p>

      {lost.length > 0 && (
        <>
          <h3 className="mt-8 text-xl font-bold text-foreground">{lost.length === 1 ? "Look at this topic first" : "Look at these two topics first"}</h3>
          <ul className="mt-4 space-y-5">
            {lost.map((t) => {
              const pages = t.subs.flatMap((s) => {
                const href = hrefOf(s);
                return href ? [{ href, name: topics[s].name }] : [];
              });
              const bare = t.subs.some((s) => !hrefOf(s));
              return (
                <li key={t.num}>
                  <p className="text-lg font-semibold leading-snug text-foreground">{t.name}</p>
                  <p className="text-base tabular-nums text-muted-foreground">
                    {t.wrong} of {t.of} wrong. {(pages.length > 0 || (bare && read)) && "Practise:"}
                  </p>
                  <ul className="flex flex-wrap gap-x-5">
                    {pages.map((p) => (
                      <li key={p.href}>
                        <Link prefetch={false} href={p.href} className={cn(inlineLink, link)}>
                          {p.name}
                        </Link>
                      </li>
                    ))}
                    {bare && read && (
                      <li>
                        <Link prefetch={false} href={read.href} className={cn(inlineLink, link)}>
                          {read.label}
                        </Link>
                      </li>
                    )}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Review questions={questions} place={place} missed={missed} topics={topics} hrefOf={hrefOf} read={read} />

      <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-6">
        {next && (
          <Link prefetch={false} href={next.href} className={cn(goldAction, "w-full sm:w-auto")}>
            Go to {next.name}
          </Link>
        )}
        <button type="button" onClick={again} className={cn(textAction, "text-base")}>
          Clear my answers and do this one again
        </button>
      </div>
    </>
  );
}

/** One marked question at a time: the ones they missed, or all 40. */
function Review({ questions, place, missed, topics, hrefOf, read }: { questions: MockQuestion[]; place: Place; missed: number[]; topics: Record<string, MockTopic>; hrefOf: (sub: string) => string | null; read?: MockProps["read"] }) {
  const [every, setEvery] = useState(missed.length === 0);
  const [at, setAt] = useState(0);
  const [night] = useNight();
  const top = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if ((top.current?.getBoundingClientRect().top ?? 0) < 72) top.current?.scrollIntoView({ block: "start" });
    title.current?.focus({ preventScroll: true });
  }, [at]);

  const list = every ? questions.map((_, k) => k) : missed;
  const k = list[at];
  const q = questions[k];
  const got = place.a[k];
  const ok = got === q.correct;
  const step = (to: number) => {
    moved.current = true;
    setAt(to);
  };
  const show = (all: boolean) => {
    setEvery(all);
    setAt(0);
  };
  const href = hrefOf(q.sub);

  return (
    <section aria-label="Your answers" ref={top} className="mt-12 scroll-mt-24">
      <h3 className="text-xl font-bold text-foreground">Go through your answers</h3>
      {missed.length > 0 && (
        <div role="group" aria-label="Which questions to show" className={cn(segGroup, "mt-4")}>
          <button type="button" aria-pressed={!every} onClick={() => show(false)} className={seg(!every)}>
            {missed.length === 1 ? "The 1 I missed" : `The ${missed.length} I missed`}
          </button>
          <button type="button" aria-pressed={every} onClick={() => show(true)} className={seg(every)}>
            All 40
          </button>
        </div>
      )}
      <h4 ref={title} tabIndex={-1} className="mt-6 text-lg font-semibold tabular-nums text-foreground outline-none">
        Question {k + 1}
        <span className="ml-3 text-sm font-normal text-muted-foreground">{ok ? "You got this right" : got === "." ? `You left this blank. The answer is ${q.correct}` : `You chose ${got}. The answer is ${q.correct}`}</span>
      </h4>
      <div className="mt-3">
        <McqText key={k} text={q.text} n={k + 1} correct={q.correct} wrong={ok || got === "." ? [] : [got]} out onPick={() => undefined} />
      </div>
      <div className="mt-5 max-w-[60ch] space-y-3 text-base leading-relaxed text-body">
        <p>
          <strong className="font-semibold text-foreground">Why it is {q.correct}:</strong> {q.reason.why}
        </p>
        {!ok && q.reason.not[got] && (
          <p>
            <strong className="font-semibold text-foreground">Why not {got}:</strong> {q.reason.not[got]}
          </p>
        )}
        <p className="text-foreground">
          <strong className="font-semibold">Remember:</strong> {q.reason.rule}
        </p>
      </div>
      {q.mine ? (
        <Mine>
          It tests topic {q.sub}, {topics[q.sub]?.name}, on page {q.mine} of the 2027 syllabus.
        </Mine>
      ) : (
        <div className="mt-4 text-sm text-muted-foreground">
          <p>
            Question {q.n} in{" "}
            <a href={q.questionPaper} target="_blank" rel="noopener" className={cn(inlineLink, "-my-3 inline-block py-3")}>
              {q.paper}
            </a>
          </p>
          {q.seg && <OnThePaper key={k} seg={q.seg} night={night} alt={`Question ${q.n} from ${q.paper}`} />}
        </div>
      )}
      {(href || read) && (
        <p className="mt-1">
          <Link prefetch={false} href={href ?? read!.href} className={cn(inlineLink, "inline-flex min-h-11 items-center text-sm")}>
            {href ? `More questions on ${topics[q.sub].name}` : read!.label}
          </Link>
        </p>
      )}
      {list.length > 1 && (
        <div className="mt-5 flex items-center gap-3">
          <button type="button" disabled={at === 0} onClick={() => step(at - 1)} className={quietAction}>
            Back
          </button>
          <button type="button" disabled={at === list.length - 1} onClick={() => step(at + 1)} className={quietAction}>
            Next
          </button>
          <p className="ml-1 text-sm tabular-nums text-muted-foreground">
            {at + 1} of {list.length}
          </p>
        </div>
      )}
    </section>
  );
}
