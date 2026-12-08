"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { BookProgress } from "@/lib/syllabus-progress";
import type { DailyQuestion } from "@/app/api/daily-five/route";
import { Crop } from "@/components/past-papers/TopicalList";
import { directPaperImg } from "@/lib/paper-files";
import { recordAnswers } from "@/components/past-papers/progress";
import { useBackToClose } from "@/components/student/useBackToClose";
import { useFocusTrap } from "@/components/student/useFocusTrap";
import { Icon } from "@/components/ui";
import { Button, buttonClasses } from "@/components/ui/Button";
import { PortalAmbient } from "@/components/PortalAmbient";
import { cn } from "@/lib/cn";
import { useNow } from "@/hooks/useNow";

/**
 * Daily 5: five real past paper multiple choice questions a day, only from
 * chapters the class has covered. About three minutes of recall, which is the
 * habit that keeps earlier topics from fading. Answers are kept on this
 * device only (and feed the past paper mistakes list, like the public pages).
 */
const KEY = "ht-daily5";
const LETTERS = ["A", "B", "C", "D"] as const;

/** The day number in Pakistan time, so the set turns over at local midnight. */
const dayOf = (ms: number) => Math.floor((ms + 5 * 3_600_000) / 86_400_000);

/**
 * Each pick sits next to the id of the question it answers, so a set that
 * changes during the day (a new chapter released) never scores an old pick
 * against a different question. Saves from before `ids` existed are by
 * position, and still read that way.
 */
type Saved = { day: number; picks: string[]; ids?: string[] };
function load(day: number): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    if (s?.day === day && Array.isArray(s.picks)) return { day, picks: s.picks, ids: Array.isArray(s.ids) ? s.ids : undefined };
  } catch {}
  return { day, picks: [], ids: [] };
}
function save(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {}
}
/** The pick for each question of the set, in set order (undefined: not answered). */
function picksFor(saved: Saved, questions: DailyQuestion[]): (string | undefined)[] {
  const ids = saved.ids;
  return questions.map((q, i) => {
    if (!ids) return saved.picks[i];
    const at = ids.indexOf(q.id);
    return at >= 0 ? saved.picks[at] : undefined;
  });
}

/**
 * What Home's "nothing due" line needs to know about today's Daily 5, shared
 * from the card below: whether there is a set, and how much of it is done.
 * `ready` stays false until the set has loaded.
 */
export type DailyFiveStatus = { ready: boolean; available: boolean; answered: number; total: number };
let status: DailyFiveStatus = { ready: false, available: false, answered: 0, total: 0 };
const listeners = new Set<() => void>();
let opener: (() => void) | null = null;
function publish(next: DailyFiveStatus) {
  if (next.ready === status.ready && next.available === status.available && next.answered === status.answered && next.total === status.total) return;
  status = next;
  for (const f of listeners) f();
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export function useDailyFiveStatus(): DailyFiveStatus {
  return useSyncExternalStore(subscribe, () => status, () => status);
}
/** Opens the Daily 5 sheet from elsewhere on Home (the card must be on the page). */
export function openDailyFive() {
  opener?.();
}
/** Today's answers saved on this device, before the set has loaded. */
export function dailyFiveAnsweredToday(nowMs: number): number {
  if (typeof window === "undefined") return 0;
  return load(dayOf(nowMs)).picks.length;
}

/** A short tap on phones that can, paired with the pulse. */
function buzz() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(12);
  } catch {}
}

const cache = new Map<string, Promise<DailyQuestion[]>>();
function fetchSet(query: string, day: number) {
  const k = `${query}@${day}`;
  if (!cache.has(k))
    cache.set(
      k,
      fetch(`/api/daily-five?s=${encodeURIComponent(query)}&d=${day}`)
        .then((r) => (r.ok ? r.json() : { questions: [] }))
        .then((x: { questions?: DailyQuestion[] }) => x.questions ?? [])
        .catch(() => {
          cache.delete(k);
          return [];
        }),
    );
  return cache.get(k)!;
}

export function DailyFive({ books }: { books: BookProgress[] }) {
  // Covered chapters per past paper syllabus, as the route reads them.
  const query = useMemo(() => {
    const byCode = new Map<string, Set<string>>();
    for (const b of books) for (const c of b.chapters) if (c.out) byCode.set(b.paperCode, (byCode.get(b.paperCode) ?? new Set()).add(c.num));
    return [...byCode].map(([code, set]) => `${code}:${[...set].join(",")}`).join("|");
  }, [books]);

  // Home only renders once the student is signed in, in the browser, so the
  // saved answers can be read straight away. The day follows the clock, so a
  // Home left open overnight moves on to the new set.
  const day = dayOf(useNow());
  const [stored, setStored] = useState<Saved>(() => (typeof window === "undefined" ? { day, picks: [], ids: [] } : load(day)));
  const saved: Saved = stored.day === day ? stored : { day, picks: [], ids: [] };
  const [loaded, setLoaded] = useState<{ key: string; questions: DailyQuestion[] } | null>(null);
  const [open, setOpen] = useState(false);
  const setKey = `${query}@${day}`;
  const questions = query && loaded?.key === setKey ? loaded.questions : null;

  useEffect(() => {
    if (!query) return;
    let live = true;
    fetchSet(query, day).then((q) => live && setLoaded({ key: `${query}@${day}`, questions: q }));
    return () => {
      live = false;
    };
  }, [query, day]);

  // A quick double tap must count once, not twice (in the score and in the
  // past paper mistakes list).
  const taken = useRef(new Set<string>());
  const answer = useCallback(
    (q: DailyQuestion, letter: string) => {
      const once = `${day}:${q.id}`;
      if (taken.current.has(once)) return;
      taken.current.add(once);
      setStored((prev) => {
        const base: Saved = prev.day === day ? prev : { day, picks: [], ids: [] };
        // An old by-position save gets its ids now, from the set it was made on.
        const ids = base.ids ?? (questions ?? []).slice(0, base.picks.length).map((x) => x.id);
        if (ids.includes(q.id)) return base;
        const next: Saved = { day, picks: [...base.picks, letter], ids: [...ids, q.id] };
        save(next);
        return next;
      });
      recordAnswers([{ id: q.id, right: letter === q.a }]);
    },
    [day, questions],
  );

  // Home's "nothing due" line reads how today's set stands, and can open it.
  const answeredNow = questions ? picksFor(saved, questions).filter((p) => p !== undefined).length : 0;
  useEffect(() => {
    publish({ ready: !query || questions !== null, available: !!questions?.length, answered: answeredNow, total: questions?.length ?? 0 });
  }, [query, questions, answeredNow]);
  useEffect(() => {
    opener = () => setOpen(true);
    return () => {
      opener = null;
      publish({ ready: false, available: false, answered: 0, total: 0 });
    };
  }, []);

  // Nothing covered yet, or a subject with no multiple choice paper: no card.
  if (!questions || questions.length === 0) return null;

  const picks = picksFor(saved, questions);
  const total = questions.length;
  const answered = picks.filter((p) => p !== undefined).length;
  const done = answered >= total;
  const score = questions.reduce((n, q, i) => n + (picks[i] === q.a ? 1 : 0), 0);

  return (
    // A plain row: Home's study card draws the surface and the lines between rows.
    <li>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="row-link group flex w-full items-center gap-4 px-5 py-3.5 text-left sm:px-6 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        <Dots total={total} picks={picks} questions={questions} />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-ink">Daily 5</span>
          <span className="block text-sm text-ink-2">
            {done
              ? `${score} of ${total} today. New questions tomorrow.`
              : answered
                ? `${total - answered} to go. Pick up where you left off.`
                : "Five questions from topics you've covered. About 3 min."}
          </span>
        </span>
        <span className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0 group-hover:border-ink-3" })}>
          {done ? "Review" : answered ? "Continue" : "Start"}
          <Icon.ChevronRight className="h-4 w-4" />
        </span>
      </button>
      {open &&
        createPortal(
          <Sheet questions={questions} picks={picks} onAnswer={answer} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </li>
  );
}

/** Five small marks: green for right, red for wrong, hollow for not done yet. */
function Dots({ total, picks, questions }: { total: number; picks: (string | undefined)[]; questions: DailyQuestion[] }) {
  return (
    <span aria-hidden className="grid h-10 w-10 shrink-0 grid-cols-3 content-center justify-items-center gap-1 rounded-full bg-surface-2 px-2">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            picks[i] === undefined ? "bg-white/20" : picks[i] === questions[i].a ? "bg-success" : "bg-error",
          )}
        />
      ))}
    </span>
  );
}

function Sheet({
  questions,
  picks,
  onAnswer,
  onClose,
}: {
  questions: DailyQuestion[];
  picks: (string | undefined)[];
  onAnswer: (q: DailyQuestion, letter: string) => void;
  onClose: () => void;
}) {
  const total = questions.length;
  const finished = picks.every((p) => p !== undefined);
  // Open on the next unanswered question, or the summary once all are done.
  const [i, setI] = useState(() => {
    const next = picks.findIndex((p) => p === undefined);
    return next < 0 ? total : next;
  });
  useBackToClose(onClose);
  // Keyboard focus moves into the Daily 5, stays there, and returns on close.
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box);

  // Fetch every question image now, so the next one is already there.
  useEffect(() => {
    for (const qq of questions) new Image().src = directPaperImg(qq.segs[0].img);
  }, [questions]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // A second go at the ones missed: it never changes today's score, but a
  // right answer takes the question off the past paper mistakes list.
  const [again, setAgain] = useState<{ list: number[]; at: number; picks: Record<number, string> } | null>(null);
  const [againDone, setAgainDone] = useState<{ right: number; of: number } | null>(null);
  const missed = questions.map((qq, k) => (picks[k] !== undefined && picks[k] !== qq.a ? k : -1)).filter((k) => k >= 0);

  const k0 = again ? again.list[again.at] : i;
  const q = again ? questions[k0] : i < total ? questions[i] : null;
  const pick = again ? again.picks[k0] : q ? picks[i] : undefined;
  const score = questions.reduce((n, qq, k) => n + (picks[k] === qq.a ? 1 : 0), 0);
  // After a wrong first pick the other letters stay live: the student keeps
  // going until they find the right one. Only the first pick is scored and
  // saved; these later tries live on this screen only.
  const [tries, setTries] = useState<Record<string, string[]>>({});
  const triesKey = q ? `${again ? "again" : "first"}:${q.id}` : "";
  const extra = tries[triesKey] ?? [];
  const solved = !!q && pick !== undefined && (pick === q.a || extra.includes(q.a));
  const choose = (qq: DailyQuestion, letter: string) => {
    if (pick !== undefined) {
      if (solved || letter === pick || extra.includes(letter)) return;
      buzz();
      setTries((t) => ({ ...t, [triesKey]: [...extra, letter] }));
      return;
    }
    buzz();
    if (!again) return onAnswer(qq, letter);
    if (again.picks[k0] !== undefined) return;
    setAgain({ ...again, picks: { ...again.picks, [k0]: letter } });
    recordAnswers([{ id: qq.id, right: letter === qq.a }]);
  };
  const next = () => {
    if (!again) return setI(i + 1);
    if (again.at + 1 < again.list.length) return setAgain({ ...again, at: again.at + 1 });
    setAgainDone({ right: again.list.filter((k) => again.picks[k] === questions[k].a).length, of: again.list.length });
    setAgain(null);
    setI(total);
  };
  // The topic missed most today, for the notes nudge on a tough set.
  const toughTopic = (() => {
    const n = new Map<string, number>();
    for (const k of missed) n.set(questions[k].topic, (n.get(questions[k].topic) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  })();

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Daily 5" className="fixed inset-0 z-[70] flex flex-col bg-paper text-ink outline-none">
      <PortalAmbient />
      <header className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
        >
          <Icon.Close className="h-5 w-5" />
        </button>
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {questions.map((qq, k) => (
            <span
              key={qq.id}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-200",
                picks[k] === undefined ? (k === i ? "bg-white/35" : "bg-white/10") : picks[k] === qq.a ? "bg-brand" : "bg-white/25",
              )}
            />
          ))}
        </div>
        <span className="w-11 text-right text-sm tabular-nums text-ink-3">{again ? `${again.at + 1}/${again.list.length}` : q ? `${i + 1}/${total}` : ""}</span>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-xl px-4 pb-10 pt-2">
          {q ? (
            <div key={q.id} className="animate-fade-up">
              <p className="text-sm font-medium text-ink-3">
                {again ? "Second go. " : ""}{q.topic}, {q.c} Q{q.n}
              </p>
              <div className="mt-3 overflow-hidden rounded-tile ring-1 ring-hairline-strong">
                <Crop seg={q.segs[0]} night={false} alt={`Question ${q.n} from ${q.c}`} />
              </div>
              <div role="group" aria-label="Your answer" className="mt-4 grid grid-cols-4 gap-2">
                {LETTERS.map((L) => {
                  const right = L === q.a;
                  const mine = L === pick;
                  // Tried and wrong: their first pick or a later try.
                  const missedL = !right && (mine || extra.includes(L));
                  const live = !pick || (!solved && !missedL);
                  const last = L === (extra.length ? extra[extra.length - 1] : pick);
                  return (
                    <button
                      key={L}
                      type="button"
                      disabled={!live}
                      onClick={() => choose(q, L)}
                      aria-label={`Answer ${L}${pick ? (right && solved ? ", correct" : missedL ? ", wrong" : "") : ""}`}
                      // Untried letters stay tappable until the right one is found. Right: a gold ring
                      // (filled softly when found). Wrong: crossed out and quiet. The tapped one pulses once.
                      className={cn(
                        "relative flex h-14 items-center justify-center rounded-tile border text-lg font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                        live && "border-border-strong bg-surface text-ink hover:border-ink-3 active:scale-[0.98]",
                        solved && right && "border-brand bg-brand-soft text-ink ring-1 ring-inset ring-brand",
                        missedL && "border-border text-ink-3 line-through decoration-2",
                        solved && !right && !missedL && "border-border text-ink-3",
                        last && "pulse-confirm",
                      )}
                    >
                      {L}
                    </button>
                  );
                })}
              </div>
              <div aria-live="polite" className="mt-4 min-h-[3.5rem]">
                {pick && !solved && (
                  <p className="pt-3 text-base font-semibold text-ink">
                    {extra.length ? "Not that one either. Keep going." : "Not quite. Try another one."}
                  </p>
                )}
                {pick && solved && (
                  <div className="flex items-center justify-between gap-3">
                    <p className={cn("text-base font-semibold", pick === q.a ? "text-brand" : "text-ink")}>
                      {pick === q.a ? "Right." : `That's it, ${q.a}. Your first pick is the one that counts.`}
                    </p>
                    <Button size="lg" onClick={next} autoFocus className="shrink-0">
                      {again ? (again.at + 1 < again.list.length ? "Next" : "Done") : i + 1 < total ? "Next" : "See score"}
                      <Icon.ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="animate-fade-up pt-8 text-center">
              <p className="text-sm font-medium text-ink-3">{finished ? "Today's Daily 5" : "Daily 5"}</p>
              <p className="mt-3 text-title-lg font-bold tracking-[-0.025em] text-ink tabular-nums">
                {score}
                <span className="text-xl text-ink-3"> of {total}</span>
              </p>
              <p className="mx-auto mt-4 max-w-xs text-base text-ink-2">
                {score === total
                  ? "Every one right. That's how topics stick."
                  : againDone
                    ? againDone.right === againDone.of
                      ? "Second go: every one right. That's the one that counts."
                      : `Second go: ${againDone.right} of ${againDone.of} right. Those topics are worth ten minutes this week.`
                    : score >= total - 2
                      ? `Good work. The ${missed.length === 1 ? "one" : missed.length === 2 ? "two" : missed.length} you missed ${missed.length === 1 ? "is" : "are"} saved for another go.`
                      : `Tough set. The notes on ${toughTopic ?? "these topics"} will help.`}
              </p>
              {finished && score < total && !againDone && missed.length > 0 && (
                score >= total - 2 ? (
                  <Button variant="secondary" size="lg" className="mt-5" onClick={() => setAgain({ list: missed, at: 0, picks: {} })}>
                    Try {missed.length === 1 ? "it" : "them"} again
                  </Button>
                ) : (
                  <Link href="/notes" className={buttonClasses({ variant: "secondary", size: "lg", className: "mt-5" })}>
                    Open the notes
                  </Link>
                )
              )}
              <ul className="surface mx-auto mt-8 max-w-sm divide-y divide-hairline overflow-hidden rounded-card text-left">
                {questions.map((qq, k) => {
                  // Not answered yet (the day's set can change when a new note comes out): an empty ring, not a cross.
                  const unanswered = picks[k] === undefined;
                  const ok = picks[k] === qq.a;
                  return (
                    <li key={qq.id}>
                      <button
                        type="button"
                        onClick={() => setI(k)}
                        aria-label={`Question ${qq.n}, ${qq.topic}: ${unanswered ? "not answered yet" : ok ? "right" : "wrong"}`}
                        className="row-link flex min-h-12 w-full items-center gap-3 px-5 py-3 text-base"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                            unanswered ? "border border-border-strong" : ok ? "bg-success-soft text-success" : "bg-error-soft text-error",
                          )}
                        >
                          {unanswered ? null : ok ? <Icon.Check className="h-3.5 w-3.5" /> : <Icon.Close className="h-3.5 w-3.5" />}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-ink">{qq.topic}</span>
                        <span className="text-sm text-ink-3 tabular-nums">Q{qq.n}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Button size="lg" onClick={onClose} className="mt-8">
                Done
              </Button>
              <p className="mt-3 text-sm text-ink-3">New questions tomorrow.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
