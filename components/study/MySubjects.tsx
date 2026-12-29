"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProgress } from "@/components/past-papers/progress";
import { MY_LEVELS, MY_SUBJECTS } from "@/lib/my-subjects-list";
import { clearSubjects, pickSubjects, useMySubjects } from "@/lib/my-subjects";

export interface SubjectCard {
  /** Past paper code. */
  code: string;
  /** The first exam of each part. */
  exams: Array<{ label: string; date: string; words: string }>;
  /** Newest first. */
  next: Array<{ key: string; num: string; code: string; href: string }>;
  links: Array<{ href: string; label: string }>;
}

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const quiet = `inline-flex min-h-11 items-center text-base font-semibold text-body underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-ink ${focus}`;
const button = `inline-flex min-h-12 items-center justify-center rounded-full px-7 text-base font-semibold tabular-nums transition-colors duration-150 ${focus}`;

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const daysTo = (date: string, from: string) => Math.round((Date.parse(date) - Date.parse(from)) / 86_400_000);

/** Three levels, three subjects each: tap to switch on or off. */
function Picker({ start, onDone, onClear }: { start: string[]; onDone: () => void; onClear?: () => void }) {
  const [on, setOn] = useState(start);
  return (
    <div className="mt-8">
      <div className="space-y-6">
        {MY_LEVELS.map((level) => (
          <fieldset key={level} className="min-w-0">
            <legend className="text-base font-semibold text-foreground">{level}</legend>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(["Accounting", "Business", "Economics"] as const).map((subject) => {
                const s = MY_SUBJECTS.find((x) => x.level === level && x.subject === subject)!;
                const is = on.includes(s.code);
                return (
                  <button
                    key={s.code}
                    type="button"
                    aria-pressed={is}
                    onClick={() => setOn(is ? on.filter((c) => c !== s.code) : [...on, s.code])}
                    className={`flex min-h-20 flex-col items-center justify-start rounded-tile border px-1 py-3 text-center transition-colors duration-150 ${is ? "border-white/25 bg-white/[0.1] text-ink" : "border-hairline-strong text-muted-foreground hover:text-foreground"} ${focus}`}
                  >
                    <span className="text-base font-semibold">{subject}</span>
                    <span className="mt-0.5 text-sm tabular-nums">{s.next ?? s.code}</span>
                    {s.next && <span className="text-sm tabular-nums">was {s.code}</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
        <button
          type="button"
          disabled={!on.length}
          onClick={() => {
            pickSubjects(on);
            onDone();
          }}
          className={`${button} bg-gold text-band-b hover:bg-gold-hover disabled:bg-white/[0.06] disabled:text-faint`}
        >
          Save my subjects
        </button>
        {onClear && (
          <button type="button" onClick={onClear} className={quiet}>
            Clear them all
          </button>
        )}
      </div>
    </div>
  );
}

export function MySubjects({ cards }: { cards: SubjectCard[] }) {
  const { codes, ready } = useMySubjects();
  const { recent, done, wrong } = useProgress();
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLParagraphElement>(null);
  const [day, setDay] = useState("");
  useEffect(() => {
    // The visitor's own day, read after load so the page is the same for everyone.
    const t = setTimeout(() => setDay(today()), 0);
    return () => clearTimeout(t);
  }, []);
  // The buttons that were tapped are gone, so the reading place moves to the top of the page.
  const back = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  };

  const mine = codes.flatMap((c) => cards.find((x) => x.code === c) ?? []);
  const first = ready && !mine.length;

  return (
    <div>
      <p ref={top} tabIndex={-1} className="mt-4 text-lg text-muted-foreground outline-none">
        Kept on this device only. No account needed.
      </p>
      {/* Until the device is read, the room the page will need, so nothing below it jumps. */}
      {!ready && <div className="min-h-[60dvh]" />}
      {first && <p className="mt-8 text-lg leading-relaxed text-body">Pick what you study. Your papers, topics and marks will wait here.</p>}
      {(first || open) && (
        <Picker
          key={open ? "change" : "first"}
          start={codes}
          onDone={back}
          onClear={
            open && mine.length
              ? () => {
                  clearSubjects();
                  back();
                }
              : undefined
          }
        />
      )}

      {ready && !first && !open && (
        <>
          <button type="button" onClick={() => setOpen(true)} className={`mt-1 ${quiet}`}>
            Change my subjects
          </button>
          {mine.map((c, i) => {
            const s = MY_SUBJECTS.find((x) => x.code === c.code)!;
            const carry = recent.find((r) => r.c.startsWith(`${c.code}/`));
            // Someone on Papers 3 and 4 is offered those, not Paper 1.
            const senior = s.level === "AS and A Level" && carry ? /^\d{4}\/[34]/.test(carry.c) : null;
            const left = c.next.filter((p) => !done[p.key] && !(carry && carry.c === p.code));
            const next = left.find((p) => senior === null || senior === Number(p.num) > 2) ?? left[0];
            const again = Object.keys(wrong).filter((id) => id.startsWith(`${c.code}_`)).length;
            const exams = day ? c.exams.filter((e) => e.date >= day) : [];
            return (
              <section key={c.code} aria-labelledby={`s-${c.code}`} className={i ? "mt-16" : "mt-10"}>
                <h2 id={`s-${c.code}`} className="text-2xl font-bold leading-tight tabular-nums text-foreground md:text-3xl">
                  {s.name}
                </h2>
                {exams.map((e) => {
                  const n = daysTo(e.date, day);
                  return (
                    <p key={e.date} className="mt-2 text-lg leading-relaxed tabular-nums text-muted-foreground">
                      {e.label ? `First ${e.label} paper` : "First paper"}: {e.words}
                      {n === 0 ? ", today" : n === 1 ? ", tomorrow" : `, in ${n} days`}
                    </p>
                  );
                })}
                <div className="mt-5 flex flex-col items-start gap-x-6 gap-y-1 sm:flex-row sm:flex-wrap sm:items-center">
                  {next && (
                    <Link href={next.href} prefetch={false} className={`${button} mb-1 w-full sm:mb-0 sm:w-auto ${i ? "border border-hairline-strong text-foreground hover:border-white/25" : "bg-gold text-band-b hover:bg-gold-hover"}`}>
                      Next paper to try: {next.code}
                    </Link>
                  )}
                  {carry && (
                    <Link href={carry.u} prefetch={false} className={`tabular-nums ${quiet}`}>
                      Carry on with {carry.c}
                    </Link>
                  )}
                  {again > 0 && (
                    <Link href="/past-papers/progress" prefetch={false} className={`tabular-nums ${quiet}`}>
                      {again} {again === 1 ? "question" : "questions"} to try again
                    </Link>
                  )}
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
                  {c.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} prefetch={false} className={quiet}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
