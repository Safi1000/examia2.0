"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { WhatsAppButton } from "@/components/landing/WhatsAppButton";
import { cn } from "@/lib/cn";
import { fairMark, type FairScale } from "@/lib/fair-mark";
import type { GuideQuestion } from "@/lib/paper-guide";
import type { NextPaper } from "@/lib/past-papers";
import type { MarkedQuestion } from "./MarkPanel";
import { openNext, useNextPaper } from "./PaperEnd";
import { hasHelp } from "./QuestionHelp";

const gold =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const quiet =
  "inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const strong =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const heading = "text-lg font-semibold text-foreground";

/** What the mark is worth on a normal paper, and how that is worked out, once, on a tap. */
function Worth({ scale, score, paper }: { scale: FairScale; score: number; paper: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const worth = fairMark(scale.points, score);
  const same = worth === score;
  // On a short paper a mark that comes out the same says nothing.
  if (same && scale.max <= 40) return null;
  return (
    <>
      <p className="mt-2">
        {same && scale.feel === "normal" ? "This paper was about normal, so your mark means what it says." : `On a normal ${paper}, that is worth about ${same ? "the same" : worth}.`}{" "}
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="-my-3 min-h-11 whitespace-nowrap text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
          How this works
        </button>
      </p>
      {open && (
        <p id={id} className="mt-2 text-muted-foreground">
          Cambridge sets lower grade marks when a paper is harder. I compare this paper&apos;s grade marks with the middle one since 2022. It is a guide, not an official mark.
        </p>
      )}
    </>
  );
}

/** A question number to tap. */
function Dot({ n, on, label, panel, onClick }: { n: number; on: boolean; label: string; panel: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={on}
      aria-controls={panel}
      onClick={onClick}
      className={cn(
        "flex h-12 w-12 items-center justify-center rounded-full text-base font-semibold tabular-nums transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
        on ? "bg-body text-band-b" : "bg-white/[0.07] text-foreground hover:bg-white/[0.12]",
      )}
    >
      {n}
    </button>
  );
}

/**
 * The result, in the order a student needs it: the mark and its grade, what
 * that is worth, where to start putting it right, and one paper to do next.
 * Tapping a question opens its help right there.
 */
export function PaperResult({
  code,
  paper,
  score,
  total,
  grade,
  toGo,
  time,
  scale,
  qs,
  keyStr,
  answers,
  marked,
  next,
  help,
  onScheme,
  onAgain,
  share,
}: {
  /** "0452/21/M/J/25" */
  code: string;
  /** "0452 Paper 2" */
  paper: string;
  score: number;
  total: number | null;
  grade: string | null;
  /** "3 more marks would have made it a B." */
  toGo: string | null;
  time: string | null;
  scale: FairScale | null;
  qs: GuideQuestion[];
  /** Multiple choice: the answer key and what they chose. */
  keyStr: string | null;
  answers: string[];
  /** Written: the marks for each question, when they went one by one. */
  marked: MarkedQuestion[] | null;
  next: NextPaper[];
  help: (q: GuideQuestion) => ReactNode;
  onScheme: (() => void) | null;
  onAgain: () => void;
  /** The message to a friend, with their score in it. */
  share: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  const up = useNextPaper(next);
  const byN = new Map(qs.map((q) => [q.n, q] as const));
  const helpFor = (n: number) => {
    const q = byN.get(n);
    return q && hasHelp(q) ? q : null;
  };
  const toggle = (n: number) => setOpen(open === n ? null : n);
  const full = total != null && score >= total;

  // Multiple choice: every number they missed, then the topics that cost the most.
  const missed = keyStr ? [...keyStr].flatMap((k, i) => (k === "-" || k === "*" || answers[i] === k ? [] : [i + 1])) : [];
  const byTopic = new Map<string, { href: string; count: number }>();
  for (const n of missed) {
    const t = byN.get(n)?.topic;
    if (t) byTopic.set(t.name, { href: t.href, count: (byTopic.get(t.name)?.count ?? 0) + 1 });
  }
  const topics = [...byTopic].filter(([, t]) => t.count > 1).sort((a, b) => b[1].count - a[1].count).slice(0, 3);

  // Written: the three questions that dropped the most.
  const worst = marked
    ?.filter((m) => m.got < m.of)
    .sort((a, b) => b.of - b.got - (a.of - a.got) || a.n - b.n)
    .slice(0, 3);
  // Only a total: they say which went wrong.
  const ask = !keyStr && !marked && !full ? qs.filter(hasHelp).map((q) => q.n) : [];
  const numbers = keyStr ? missed : ask;
  const shown = open == null ? null : helpFor(open);
  const after = open == null ? undefined : numbers[numbers.indexOf(open) + 1];

  return (
    <section aria-label="Your result" className="pb-10 pt-5 sm:pt-2">
      <div role="status" className="max-w-[62ch] text-base leading-relaxed text-body">
        <div className="flex items-end gap-10">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Your mark</p>
            <p className="mt-2 text-6xl font-bold tabular-nums leading-none text-foreground">
              {score}
              {total != null && <span className="text-2xl font-semibold text-muted-foreground"> of {total}</span>}
            </p>
          </div>
          {grade && (
            <div>
              <p className="text-sm font-semibold text-muted-foreground">Grade</p>
              <p className="mt-2 text-6xl font-bold leading-none text-foreground">{grade}</p>
            </div>
          )}
        </div>
        {(toGo || time) && <p className="mt-5">{[toGo, time].filter(Boolean).join(" ")}</p>}
        {scale && <Worth scale={scale} score={score} paper={paper} />}
      </div>

      {full && <p className={cn(heading, "mt-8")}>Nothing dropped.</p>}

      {worst && worst.length > 0 && (
        <div className="mt-9 max-w-[62ch]">
          <h2 className={heading}>Start with these</h2>
          <ul className="mt-2">
            {worst.map((m) => {
              const q = helpFor(m.n);
              const on = open === m.n;
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold tabular-nums text-foreground">{`Question ${m.n}, ${m.got} of ${m.of}`}</span>
                    {q?.topic && <span className="block text-sm text-muted-foreground">{q.topic.name}</span>}
                  </span>
                  {q && (
                    <svg aria-hidden viewBox="0 0 20 20" className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200", on && "rotate-180")} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 8 5 5 5-5" />
                    </svg>
                  )}
                </>
              );
              return (
                <li key={m.n}>
                  {q ? (
                    <button type="button" aria-expanded={on} aria-controls={`${id}-${m.n}`} onClick={() => toggle(m.n)} className="flex min-h-16 w-full items-center gap-4 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
                      {row}
                    </button>
                  ) : (
                    <p className="flex min-h-16 items-center py-2">{row}</p>
                  )}
                  {q && on && (
                    <div id={`${id}-${m.n}`} className="pb-6 pt-1">
                      {help(q)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {numbers.length > 0 && (
        <div className="mt-9 max-w-[62ch]">
          <h2 className={heading}>{keyStr ? "The ones you missed" : "Which questions went wrong?"}</h2>
          <p className="mt-1 text-base text-muted-foreground">{keyStr ? "Tap one to see the answer." : "Tap one to get help with it."}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {numbers.map((n) => {
              const mine = keyStr ? answers[n - 1] : "";
              return (
                <li key={n}>
                  <Dot n={n} on={open === n} panel={`${id}-help`} label={keyStr ? `Question ${n}, ${mine ? `you chose ${mine}` : "left blank"}` : `Question ${n}`} onClick={() => toggle(n)} />
                </li>
              );
            })}
          </ul>
          <div id={`${id}-help`} className="scroll-mt-6 sm:scroll-mt-28">
            {shown && (
              <div key={shown.n} className="mt-6">
                <h3 className="mb-3 text-base font-semibold tabular-nums text-foreground">{`Question ${shown.n}`}</h3>
                {help(shown)}
                {keyStr && after != null && (
                  <button type="button" onClick={() => {
                      setOpen(after);
                      requestAnimationFrame(() => document.getElementById(`${id}-help`)?.scrollIntoView({ block: "start" }));
                    }} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-white/[0.07] px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                    {`Next one you missed, question ${after}`}
                  </button>
                )}
              </div>
            )}
          </div>
          {topics.length > 0 && (
            <ul className="mt-5">
              {topics.map(([name, t]) => (
                <li key={name}>
                  <Link prefetch={false} href={`${t.href}?paper=mcq`} className="inline-flex min-h-11 items-center gap-2 text-base">
                    <span className={strong}>{name}</span>
                    <span className="tabular-nums text-muted-foreground">{`${t.count} wrong`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-9">
        {up ? (
          <Link prefetch={false} href={up.href} onClick={() => openNext(code)} className={gold}>
            {`Next paper: ${up.code}`}
          </Link>
        ) : (
          next.length > 0 && (
            <Link prefetch={false} href="/past-papers/progress" className={gold}>
              See your progress
            </Link>
          )
        )}
        <div className="mt-3 flex flex-wrap gap-x-6">
          {onScheme && (
            <button type="button" onClick={onScheme} className={quiet}>
              Read the mark scheme
            </button>
          )}
          <button type="button" onClick={onAgain} className={quiet}>
            Try again
          </button>
          <WhatsAppButton to="friend" text={share} className={quiet}>
            Share on WhatsApp
          </WhatsAppButton>
        </div>
      </div>
    </section>
  );
}
