"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Crop } from "@/components/past-papers/TopicalList";
import { directPaperImg } from "@/lib/paper-files";
import { recordAnswers } from "@/components/past-papers/progress";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import { CHECKS, CHECK_SUBJECTS, checkFor, type CheckLevel, type CheckQuestion, type CheckSubject } from "@/lib/marks-check";

/**
 * "Where am I losing marks?": pick subject and level, answer ten real past
 * paper multiple choice questions, each marked the moment it is picked, then
 * see the two subtopics that cost the most, each linking to every past paper
 * question on it. Nothing to sign up for and nothing for me to mark. Answers
 * go into the past paper progress kept on this device, so misses stay on the
 * mistakes list.
 */
const LETTERS = ["A", "B", "C", "D"] as const;

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const gold = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;
const quiet = `inline-flex min-h-11 items-center font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground hover:decoration-foreground ${focusRing}`;

function Choice({ label, on, onPick, name }: { label: string; on: boolean; onPick: () => void; name: string }) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-12 cursor-pointer items-center rounded-full border px-5 text-base font-semibold transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold",
        on ? "border-white/45 bg-white/[0.08] text-foreground" : "border-hairline-strong text-muted-foreground hover:border-white/25 hover:text-foreground",
      )}
    >
      <input type="radio" name={name} checked={on} onChange={onPick} className="sr-only" />
      {label}
    </label>
  );
}

function Tick({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 14 14" fill="none" className={cn("shrink-0", className)}>
      <path d="M3 7.5l2.5 2.5L11 4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type Stage = { at: "pick" } | { at: "loading" } | { at: "failed" } | { at: "ask"; i: number } | { at: "result" };

/** "2.10" after "2.9": compare subtopic numbers part by part. */
const bySyllabus = (a: string, b: string) => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let k = 0; k < Math.max(x.length, y.length); k++) if ((x[k] ?? 0) !== (y[k] ?? 0)) return (x[k] ?? 0) - (y[k] ?? 0);
  return 0;
};

export function MarksCheck() {
  const [subject, setSubject] = useState<CheckSubject | null>(null);
  const [level, setLevel] = useState<CheckLevel | null>(null);
  const [stage, setStage] = useState<Stage>({ at: "pick" });
  const [questions, setQuestions] = useState<CheckQuestion[]>([]);
  const [picks, setPicks] = useState<Record<string, string>>({});
  // Later tries after a wrong first pick (only the first pick is scored).
  const [tries, setTries] = useState<Record<string, string[]>>({});
  const box = useRef<HTMLDivElement>(null);

  const levels = CHECKS.filter((c) => c.subject === (subject ?? "Economics")).map((c) => c.level);
  const choice = subject && level ? checkFor(subject, level) : null;

  // Each new screen starts at the top of the check, never halfway down the last one.
  const screen = stage.at === "ask" ? `ask${stage.i}` : stage.at;
  useEffect(() => {
    const el = box.current;
    if (!el || screen === "pick") return;
    if (el.getBoundingClientRect().top < 0) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    }
  }, [screen]);

  const start = async () => {
    if (!choice) return;
    setStage({ at: "loading" });
    setPicks({});
    setTries({});
    try {
      const seed = Math.floor(Math.random() * 1000);
      const res = await fetch(`/api/marks-check?k=${encodeURIComponent(choice.key)}&s=${seed}`);
      const data = (await res.json()) as { questions?: CheckQuestion[] };
      const qs = data.questions ?? [];
      if (!res.ok || qs.length === 0) throw new Error("empty");
      // Fetch every picture now, so the next question is already there.
      for (const q of qs) new Image().src = directPaperImg(q.segs[0].img);
      setQuestions(qs);
      setStage({ at: "ask", i: 0 });
      track("marks_check_start", { check: choice.key });
    } catch {
      setStage({ at: "failed" });
    }
  };

  const answer = (q: CheckQuestion, letter: string) => {
    const first = picks[q.id];
    if (first) {
      const t = tries[q.id] ?? [];
      if (first === q.a || t.includes(q.a) || letter === first || t.includes(letter)) return;
      setTries((x) => ({ ...x, [q.id]: [...t, letter] }));
      return;
    }
    setPicks((p) => ({ ...p, [q.id]: letter }));
    recordAnswers([{ id: q.id, right: letter === q.a }]);
  };

  if (stage.at === "pick" || stage.at === "loading" || stage.at === "failed")
    return (
      <div ref={box} className="scroll-mt-28">
        <fieldset>
          <legend className="text-sm font-semibold text-faint">Your subject</legend>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {CHECK_SUBJECTS.map((s) => (
              <Choice
                key={s}
                name="mc-subject"
                label={s}
                on={subject === s}
                onPick={() => {
                  setSubject(s);
                  if (level && !CHECKS.some((c) => c.subject === s && c.level === level)) setLevel(null);
                }}
              />
            ))}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-faint">Business papers have no multiple choice questions, so this check is for Accounting and Economics.</p>
        </fieldset>

        {subject && (
          <fieldset className="animate-fade-up mt-8">
            <legend className="text-sm font-semibold text-faint">Your level</legend>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {levels.map((l) => (
                <Choice key={l} name="mc-level" label={l} on={level === l} onPick={() => setLevel(l)} />
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="button" onClick={start} disabled={!choice || stage.at === "loading"} className={cn(gold, "w-full sm:w-auto")}>
            {stage.at === "loading" ? "Picking your questions" : "Start the ten questions"}
          </button>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {stage.at === "failed" ? "The questions didn't load. Check your connection and press Start again." : ""}
          </p>
        </div>
      </div>
    );

  if (stage.at === "ask") {
    const q = questions[stage.i];
    const pick = picks[q.id];
    const extra = tries[q.id] ?? [];
    const solved = !!pick && (pick === q.a || extra.includes(q.a));
    const last = stage.i + 1 >= questions.length;
    return (
      <div ref={box} className="scroll-mt-28">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold tabular-nums text-muted-foreground">
            Question {stage.i + 1} of {questions.length}
          </p>
          <ol aria-hidden className="flex items-center gap-1.5">
            {questions.map((qq, k) => (
              <li
                key={qq.id}
                className={cn(
                  "h-1.5 w-1.5 rounded-full transition-colors duration-200",
                  k === stage.i ? "bg-foreground" : picks[qq.id] ? "bg-white/45" : "bg-white/15",
                )}
              />
            ))}
          </ol>
        </div>

        <div key={q.id} className="animate-fade-up mt-4">
          <div className="overflow-hidden rounded-field">
            <Crop seg={q.segs[0]} night={false} alt={`Question ${q.n} from Cambridge paper ${q.c}`} />
          </div>
          <div role="group" aria-label="Your answer" className="mt-4 grid grid-cols-4 gap-2.5">
            {LETTERS.map((L) => {
              const right = L === q.a;
              const missed = !right && (L === pick || extra.includes(L));
              const live = !pick || (!solved && !missed);
              return (
                <button
                  key={L}
                  type="button"
                  disabled={!live}
                  onClick={() => answer(q, L)}
                  aria-label={`Answer ${L}${pick ? (right && solved ? ", correct" : missed ? ", not correct" : "") : ""}`}
                  className={cn(
                    "flex h-14 items-center justify-center gap-1.5 rounded-field border text-lg font-bold transition-colors duration-150",
                    focusRing,
                    live && "border-hairline-strong text-foreground hover:border-white/30 hover:bg-white/[0.04] motion-safe:active:scale-[0.98]",
                    solved && right && "border-foreground bg-foreground text-band-b",
                    missed && "border-dashed border-white/35 text-muted-foreground line-through decoration-2",
                    solved && !right && !missed && "border-hairline text-faint",
                  )}
                >
                  {L}
                  {solved && right && <Tick className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>

          <div aria-live="polite" className="mt-5 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-3">
            {pick && !solved && (
              <p className="text-base font-semibold text-foreground">{extra.length ? "Not that one either. Keep going." : "Not quite. Try another one."}</p>
            )}
            {solved && (
              <>
                <p className="text-base font-semibold text-foreground">{pick === q.a ? "Right." : `That's it, ${q.a}. Your first pick is the one that counts.`}</p>
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    if (!last) return setStage({ at: "ask", i: stage.i + 1 });
                    setStage({ at: "result" });
                    track("marks_check_done", { right: questions.filter((x) => picks[x.id] === x.a).length });
                  }}
                  className={cn(gold, "min-w-[9rem]")}
                >
                  {last ? "See my result" : "Next"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // The result: the subtopics that cost the most, worst first.
  const right = questions.filter((q) => picks[q.id] === q.a).length;
  const stats = new Map<string, { sub: string; name: string; href: string; asked: number; missed: number }>();
  for (const q of questions) {
    const s = stats.get(q.sub) ?? { sub: q.sub, name: q.name, href: q.href, asked: 0, missed: 0 };
    s.asked += 1;
    if (picks[q.id] !== q.a) s.missed += 1;
    stats.set(q.sub, s);
  }
  const weakest = [...stats.values()]
    .filter((s) => s.missed > 0)
    .sort((a, b) => b.missed - a.missed || b.missed / b.asked - a.missed / a.asked || bySyllabus(a.sub, b.sub))
    .slice(0, 2);

  return (
    <div ref={box} className="animate-fade-up scroll-mt-28">
      <p className="text-sm font-semibold tabular-nums text-muted-foreground">
        Your result, {right} of {questions.length}
      </p>
      <h2 className="mt-3 max-w-[22ch] text-balance text-3xl font-bold leading-[1.12] text-foreground md:text-4xl">
        {weakest.length === 2
          ? "These two topics cost you the most today. Start here."
          : weakest.length === 1
            ? "This topic cost you the most today. Start here."
            : "Ten out of ten. Nothing cost you marks today."}
      </h2>

      {weakest.length > 0 && (
        <>
          <ul className="mt-8 space-y-2">
            {weakest.map((s) => (
              <li key={s.sub}>
                <Link href={s.href} className={cn("group flex min-h-14 items-center justify-between gap-4 rounded-field py-2", focusRing)}>
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold leading-snug text-foreground">{s.name}</span>
                    <span className="mt-0.5 block text-sm tabular-nums text-faint">
                      {s.missed} of {s.asked} missed
                    </span>
                  </span>
                  <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-faint transition-transform duration-150 motion-safe:group-hover:translate-x-0.5">
                    <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
          <Link href={weakest[0].href} className={cn(gold, "mt-8 w-full text-balance py-3 text-center sm:w-auto")}>
            Practise {weakest[0].name} questions
          </Link>
          <p className="mt-6 text-base text-muted-foreground">This is exactly where I&apos;d start you in class.</p>
        </>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-base">
        {weakest.length === 0 ? (
          <button type="button" onClick={start} className={cn(gold, "w-full sm:w-auto")}>
            Try ten more
          </button>
        ) : (
          <button type="button" onClick={start} className={quiet}>
            Try ten more
          </button>
        )}
        {weakest.length > 0 && (
          <Link href="/past-papers/progress" className={quiet}>
            See the ones you missed
          </Link>
        )}
        <button type="button" onClick={() => setStage({ at: "pick" })} className={quiet}>
          Change subject
        </button>
      </div>
    </div>
  );
}
