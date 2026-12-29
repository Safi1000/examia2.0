"use client";

/**
 * The list on /key-terms/mixed-up. Every pair is in the page as it loads; the
 * three buttons only choose which subject is on show. Each pair has one check
 * question that opens in place. Nothing is scored, kept or sent.
 */
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { chip, inlineLink, quietAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";
import type { MixedUpPair } from "@/lib/mixed-up";
import { MY_SUBJECTS, type SubjectWord } from "@/lib/my-subjects-list";
import { useMySubjects } from "@/lib/my-subjects";

const SUBJECTS: SubjectWord[] = ["Accounting", "Business", "Economics"];
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

const onHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readHash = () => decodeURIComponent(window.location.hash.slice(1));

export function MixedUp({ pairs }: { pairs: MixedUpPair[] }) {
  const { codes } = useMySubjects();
  const hash = useSyncExternalStore(onHash, readHash, () => "");
  // A choice holds until a link to another pair is followed.
  const [chosen, setChosen] = useState<{ subject: SubjectWord; hash: string } | null>(null);

  const linked = pairs.find((p) => p.id === hash);
  const mine = MY_SUBJECTS.find((s) => s.code === codes[0])?.subject;
  const subject = (chosen?.hash === hash ? chosen.subject : null) ?? linked?.subject ?? mine ?? "Accounting";

  // The linked pair may have been out of sight when the browser looked for it.
  const target = linked?.id;
  useEffect(() => {
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [target]);

  return (
    <>
      <noscript>
        <style>{`[data-mixed-up]{display:block!important}`}</style>
      </noscript>
      <div role="group" aria-label="Subject" className="fs-noprint mt-8 flex gap-2">
        {SUBJECTS.map((s) => (
          <button key={s} type="button" aria-pressed={s === subject} onClick={() => setChosen({ subject: s, hash })} className={chip(s === subject)}>
            {s}
          </button>
        ))}
      </div>
      {SUBJECTS.map((s) => (
        <section key={s} data-mixed-up hidden={s !== subject} aria-labelledby={`mixed-${s}`}>
          <h2 id={`mixed-${s}`} className="mu-subject sr-only">
            {s}
          </h2>
          <ul className="mu-list mt-12 space-y-16">
            {pairs
              .filter((p) => p.subject === s)
              .map((p) => (
                <Pair key={p.id} p={p} />
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Pair({ p }: { p: MixedUpPair }) {
  return (
    <li id={p.id} className="mu-pair scroll-mt-28">
      <h3 className="text-balance text-2xl font-bold leading-tight text-foreground md:text-3xl">{p.title}</h3>
      <details className="fs-noprint group">
        <summary className={cn("inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm text-faint transition-colors duration-150 hover:text-foreground [&::-webkit-details-marker]:hidden", focus)}>
          In {p.count} examiner {p.count === 1 ? "report" : "reports"}
          {p.aLevelOnly && <>, AS and A Level only</>}
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 transition-transform duration-150 group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m8 5 5 5-5 5" />
          </svg>
        </summary>
        <ul className="mb-4 text-base text-muted-foreground">
          {p.reports.map((r) => (
            <li key={r.label + r.links[0].code} className="flex flex-wrap items-center gap-x-3">
              <span>{r.label}</span>
              {r.links.map((l) => (
                <Link key={l.code} prefetch={false} href={l.href} aria-label={`${l.code} examiner report, ${r.label}`} className={cn("inline-flex min-h-11 min-w-11 items-center tabular-nums", inlineLink, focus)}>
                  {l.code}
                </Link>
              ))}
            </li>
          ))}
        </ul>
      </details>
      <dl className="mu-terms mt-2 space-y-3 text-lg leading-relaxed">
        {p.terms.map((t) => (
          <div key={t.name}>
            <dt className="font-semibold text-body">{t.name}</dt>
            <dd className="max-w-[60ch] text-muted-foreground">{t.means}</dd>
          </div>
        ))}
      </dl>
      <div className="mu-tell mt-5">
        <p className="text-base text-faint">Tell them apart</p>
        <p className="mt-1 max-w-[52ch] text-pretty text-lg font-semibold leading-relaxed text-foreground">{p.tell}</p>
      </div>
      <div className="fs-noprint mt-5">
        <Check p={p} />
      </div>
    </li>
  );
}

function Check({ p }: { p: MixedUpPair }) {
  const { q, choices, answer, reason } = p.check;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const question = useRef<HTMLParagraphElement>(null);

  // The button goes when the question opens, so the keyboard moves on to the question.
  useEffect(() => {
    if (open) question.current?.focus({ preventScroll: true });
  }, [open]);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`Check yourself: ${p.title}`} className={quietAction}>
        Check yourself
      </button>
    );

  const done = picked !== null;
  return (
    <div className="pt-1">
      <p ref={question} id={`${p.id}-q`} tabIndex={-1} className="max-w-[56ch] text-lg leading-relaxed text-foreground outline-none">
        {q}
      </p>
      <div role="group" aria-labelledby={`${p.id}-q`} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        {choices.map((c, i) => {
          const right = done && i === answer;
          const missed = picked === i && i !== answer;
          return (
            <button
              key={c}
              type="button"
              aria-disabled={done}
              aria-label={right ? `${c}, correct` : missed ? `${c}, not correct` : undefined}
              onClick={() => {
                if (!done) setPicked(i);
              }}
              className={cn(
                "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-6 py-2 text-base font-semibold transition-colors duration-150",
                focus,
                right
                  ? "cursor-default border-success bg-success/15 text-success"
                  : missed
                    ? "cursor-default border-error/60 text-error"
                    : done
                      ? "cursor-default border-hairline text-faint"
                      : "border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]",
              )}
            >
              {(right || missed) && (
                <svg aria-hidden viewBox="0 0 20 20" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={right ? "M4.5 10.5l3.5 3.5 7.5-8" : "M5.5 5.5l9 9m0-9l-9 9"} />
                </svg>
              )}
              {c}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {done && (
          <div className="mt-5 max-w-[60ch] text-base leading-relaxed text-body">
            <p className="text-lg font-semibold text-foreground">{picked === answer ? "Right." : "Not quite."}</p>
            <p className="mt-1">{reason}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-5">
              <span>Practise this topic</span>
              {p.practise.map((t) => (
                <Link key={t.href} prefetch={false} href={t.href} aria-label={`Practise this topic, ${t.level}`} className={cn("inline-flex min-h-11 items-center", inlineLink, focus)}>
                  {t.level}
                </Link>
              ))}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
