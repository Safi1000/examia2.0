"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { readyWord, recordAnswers, useNight } from "@/components/past-papers/progress";
import { PaperPicture } from "@/components/past-papers/Crop";
import { McqText, OnThePaper } from "@/components/past-papers/McqText";
import { ShareTen, countWord } from "@/components/past-papers/ShareTen";
import { chip as chipClass, goldAction, inlineLink, quietAction, seg, segGroup, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import { LETTERS } from "@/lib/mcq-papers";
import { paperImgSrc } from "@/lib/paper-files";
import { SET_MAX, SHOWN, firstRight, fits, fixFirst, newRun, next, pick, readSaved, readTopicFile, score, solved, splitSets, type Run, type TopicItem, type TopicSet } from "@/lib/mcq-practice";

export type { TopicItem, TopicSet };

const bubble =
  "flex h-12 w-12 items-center justify-center rounded-full border text-base font-semibold transition-colors duration-150 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Kept for this tab only: phones often drop the page while the paper is open in another tab. */
const store = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) sessionStorage.removeItem(k);
      else sessionStorage.setItem(k, v);
    } catch {
      /* private browsing: the set still works, it just starts again after a reload */
    }
  },
};

/** A topic's questions: already here, or its own small file. Gives up after 20 seconds instead of waiting for ever. */
async function questionsFor(t: TopicSet): Promise<TopicItem[]> {
  if (t.items) return t.items;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  try {
    const res = await fetch(t.file ?? "", { signal: stop.signal });
    const items = res.ok ? readTopicFile(await res.json()) : null;
    if (!items) throw new Error("no questions");
    return items;
  } finally {
    clearTimeout(timer);
  }
}

const LEVEL = "mcq-level";

/** Topic practice for one subject taught at more than one level: pick the level, then the topic. */
export function LevelPractice({ subject, levels }: { subject: string; levels: Array<{ label: string; syllabus: string; topics: TopicSet[] }> }) {
  const saved = `${LEVEL}:${subject}`;
  const [syllabus, setSyllabus] = useState(levels[0].syllabus);
  useEffect(() => {
    const was = store.get(saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what this tab remembers is only known in the browser
    if (was && levels.some((l) => l.syllabus === was)) setSyllabus(was);
  }, [levels, saved]);
  const level = levels.find((l) => l.syllabus === syllabus) ?? levels[0];
  return (
    <div>
      <div role="group" aria-label={`${subject} level`} className={segGroup}>
        {levels.map((l) => (
          <button
            key={l.syllabus}
            type="button"
            aria-pressed={l.syllabus === level.syllabus}
            className={seg(l.syllabus === level.syllabus)}
            onClick={() => {
              setSyllabus(l.syllabus);
              store.set(saved, l.syllabus);
            }}
          >
            {l.label}
          </button>
        ))}
      </div>
      <div className="mt-8">
        <TopicPractice key={level.syllabus} topics={level.topics} syllabus={level.syllabus} />
      </div>
    </div>
  );
}

/** One set chosen by the page around it (the topic pages' ten questions), instead of the topic picker. */
export interface Solo {
  items: TopicItem[];
  /** Where they were, after a reload. */
  start: Run;
  /** Every step, so the page can remember it. Must be a stable function. */
  onRun: (run: Run) => void;
  /** Back to the page's own list. */
  onClose: () => void;
  /** "See all 37 questions" */
  closeLabel: string;
  /** Different questions on this topic still not tried, outside this set. */
  left: number;
  onMore: () => void;
  nextTopic?: { href: string; name: string };
  /** Only when the topic has written questions. */
  onWritten?: () => void;
  /** The address that opens the same questions, and the topic's name inside a sentence. */
  share?: { url: string; topic: string };
  /** The set came from the Progress page, so a miss goes back there. */
  fromProgress?: boolean;
}

const NO_TOPICS: TopicSet[] = [];

/** One question at a time from real past papers, checked as soon as you answer, with the reason where there is one. */
export function TopicPractice({ topics = NO_TOPICS, syllabus = "", solo }: { topics?: TopicSet[]; syllabus?: string; solo?: Solo }) {
  const saveKey = `mcq-set:${syllabus}`;
  const [chosen, setChosen] = useState<TopicSet | null>(null);
  const [got, setItems] = useState<TopicItem[] | null>(null);
  const items = solo ? solo.items : got;
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState<Run>(() => solo?.start ?? newRun());
  const [night] = useNight();
  // Only the last topic asked for may fill the screen.
  const asked = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(!!solo);

  const open = useCallback(async (t: TopicSet, at: Run = newRun()) => {
    const mine = ++asked.current;
    moved.current = true;
    setChosen(t);
    setItems(null);
    setRun(at);
    setFailed(false);
    try {
      const got = await questionsFor(t);
      if (mine !== asked.current) return;
      moved.current = true;
      setRun(fits(at, splitSets(got)[at.set]) ? at : newRun());
      setItems(got);
    } catch {
      if (mine === asked.current) setFailed(true);
    }
  }, []);

  // Back to the same question when the phone reloaded this tab.
  useEffect(() => {
    const was = readSaved(store.get(saveKey));
    const t = was && topics.find((x) => x.topic === was.topic);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what this tab remembers is only known in the browser
    if (was && t) void open(t, was.run);
    const last = asked;
    return () => {
      last.current++;
    };
  }, [open, saveKey, topics]);

  const onRun = solo?.onRun;
  useEffect(() => {
    onRun?.(run);
  }, [onRun, run]);

  useEffect(() => {
    if (chosen && items) store.set(saveKey, JSON.stringify({ topic: chosen.topic, run }));
  }, [chosen, items, run, saveKey]);

  // Each new step starts at the top of the card, and a screen reader reads it out.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const top = box.current?.getBoundingClientRect().top ?? 0;
    if (top < 72 || top > window.innerHeight * 0.3) box.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [chosen, items, run.i, run.set]);

  const start = (t: TopicSet) => {
    track("mcq_topic", { syllabus, topic: t.topic });
    void open(t);
  };
  const leave = () => {
    asked.current++;
    moved.current = true;
    store.set(saveKey, null);
    setChosen(null);
    setItems(null);
    setFailed(false);
  };
  const go = (to: Run) => {
    if (to === run) return;
    moved.current = true;
    setRun(to);
  };

  if (!chosen && !solo) {
    const parts = [
      { title: "With the reason for every answer", list: topics.filter((t) => t.reasons) },
      { title: "More topics", list: topics.filter((t) => !t.reasons) },
    ].filter((p) => p.list.length > 0);
    return (
      <div ref={box} className="scroll-mt-24 space-y-8">
        {parts.map((p) => (
          <div key={p.title}>
            {parts.length > 1 && <h3 className="mb-4 text-base font-semibold text-foreground">{p.title}</h3>}
            <div className="flex flex-wrap gap-2">
              {p.list.map((t) => {
                const count = t.count ?? t.items?.length ?? 0;
                return (
                  <button key={t.topic} type="button" className={`${chipClass(false)} text-left`} onClick={() => start(t)}>
                    {t.topic}{" "}
                    <span className="ml-1 font-normal tabular-nums text-faint">
                      {count}
                      <span className="sr-only"> {count === 1 ? "question" : "questions"}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // A set the page chose is shown whole. A topic is split into sets of ten or fewer.
  const sets = solo ? [solo.items] : splitSets(items ?? []);
  const set = sets[run.set] ?? [];
  const item = set[run.i];
  const tries = run.tries[run.i] ?? "";
  const out = !!item && solved(item, tries);
  const wrong = item ? [...tries].filter((l) => l !== item.correct && l !== SHOWN) : [];
  const samePaper = run.i > 0 && set[run.i - 1]?.paper === item?.paper;
  const answer = (l: string) => {
    if (pick(run, set, l) === run) return;
    if (!tries && item?.id) recordAnswers([{ id: item.id, right: l === item.correct }]);
    // The next question's picture is fetched while they read the reason.
    const coming = set[run.i + 1]?.seg?.img;
    if (!tries && coming) new Image().src = paperImgSrc(coming, 0);
    // From the latest state, so two very quick taps both count, in order.
    setRun((r) => pick(r, set, l));
  };
  const source = item && (
    <>
      Question {item.n} in{" "}
      <a href={item.questionPaper} target="_blank" rel="noopener" className={cn(inlineLink, "inline-block py-3 -my-3")}>
        {item.paper}
      </a>
    </>
  );
  const another = (
    <button type="button" onClick={leave} className={textAction}>
      Choose another topic
    </button>
  );

  return (
    <div ref={box} className="scroll-mt-24">
      <div className="pc-surface rounded-card p-5 sm:p-7">
        <div className="flex items-baseline justify-between gap-4">
          {solo ? (
            <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold tabular-nums leading-snug text-foreground outline-none">
              {item ? `Question ${run.i + 1} of ${set.length}` : "Your score"}
            </h2>
          ) : (
            <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold leading-snug text-foreground outline-none">
              {chosen?.topic}
            </h3>
          )}
          {item && !solo && (
            <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
              {run.i + 1} of {set.length}
            </p>
          )}
        </div>

        {!items &&
          (failed ? (
            <div role="alert" className="mt-4">
              <p className="text-base leading-relaxed text-body">This topic did not load. Check your internet, then try again.</p>
              <button type="button" onClick={() => chosen && void open(chosen, run)} className={`mt-5 ${quietAction}`}>
                Try again
              </button>
            </div>
          ) : (
            <p role="status" className="mt-4 text-base text-muted-foreground">
              Getting the questions.
            </p>
          ))}

        {item && (
          <>
            {item.text ? (
              <div className="mt-4">
                <McqText key={`${run.set}.${run.i}`} text={item.text} n={item.n} correct={item.correct} wrong={wrong} out={out} onPick={answer} />
              </div>
            ) : item.seg ? (
              <>
                {/* Edge to edge on a phone: the paper's own print is small, so it gets the whole width. */}
                <PaperPicture key={`${run.set}.${run.i}`} segs={[item.seg]} night={night} alt={`Question ${item.n} from ${item.paper}`} className="-mx-5 mt-4 sm:mx-0 sm:rounded-field" />
                <p className="mt-2 text-sm text-muted-foreground">{source}</p>
              </>
            ) : (
              <p className="mt-4 text-lg leading-relaxed text-body">
                {samePaper ? "Stay in " : "Open "}
                <a href={item.questionPaper} target="_blank" rel="noopener" className={inlineLink}>
                  {item.paper}
                </a>
                {item.page ? `, page ${item.page},` : ""} and answer <strong className="text-foreground">Question {item.n}</strong>.
              </p>
            )}
            {!item.text && (
              <div role="group" aria-label={`Your answer to question ${item.n}`} className="mt-5 flex gap-3">
                {LETTERS.map((l) => {
                  const missed = wrong.includes(l);
                  const live = !out && !missed;
                  const shade = live ? "border-hairline-strong text-foreground hover:border-white/25" : out && l === item.correct ? "border-success bg-success/15 text-success" : missed ? "border-error/60 text-error line-through decoration-2" : "border-hairline text-faint";
                  return (
                    <button key={l} type="button" disabled={!live} aria-label={`Answer ${l}${missed ? ", not correct" : out && l === item.correct ? ", correct" : ""}`} className={cn(bubble, shade)} onClick={() => answer(l)}>
                      {l}
                    </button>
                  );
                })}
              </div>
            )}

            <div aria-live="polite">
              {tries && (
                <div className="mt-6 max-w-[60ch] space-y-3 text-base leading-relaxed text-body">
                  <p className="text-lg font-semibold text-foreground">
                    {!out
                      ? wrong.length > 1
                        ? "Not that one either. Keep going."
                        : "Not quite. Try another one."
                      : firstRight(item, tries)
                        ? "Right."
                        : tries.includes(SHOWN)
                          ? `The answer is ${item.correct}.`
                          : `That's it, ${item.correct}. Your first pick is the one that counts.`}
                  </p>
                  {out && item.reason && <p>{item.reason.why}</p>}
                  {out && item.note && <p>{item.note}</p>}
                  {item.reason &&
                    wrong.map((l) =>
                      item.reason?.not[l] ? (
                        <p key={l} className="text-muted-foreground">
                          <strong className="font-semibold text-foreground">Why not {l}:</strong> {item.reason.not[l]}
                        </p>
                      ) : null,
                    )}
                  {out && item.reason && (
                    <p className="pt-1 text-foreground">
                      <strong className="font-semibold">Remember:</strong> {item.reason.rule}
                    </p>
                  )}
                </div>
              )}
            </div>
            {tries && !out && (
              <button type="button" onClick={() => answer(SHOWN)} className={`mt-2 ${textAction}`}>
                Show me the answer
              </button>
            )}
            {out && (
              <button type="button" onClick={() => go(next(run, set))} className={`mt-6 w-full sm:w-auto ${goldAction}`}>
                {run.i + 1 < set.length ? "Next question" : "See my score"}
              </button>
            )}
            {item.text && (
              <div className="mt-6 text-sm text-muted-foreground">
                <p>{source}</p>
                {item.seg && <OnThePaper key={`${run.set}.${run.i}`} seg={item.seg} night={night} alt={`Question ${item.n} from ${item.paper}`} />}
              </div>
            )}
          </>
        )}

        {items && !item && <Finish topic={chosen} set={set} run={run} more={sets[run.set + 1]?.length ?? 0} go={go} leave={leave} solo={solo} />}
      </div>
      {solo ? (
        <div className="mt-3 px-1" hidden={!item && !solo.left && !solo.nextTopic}>
          <button type="button" onClick={solo.onClose} className={textAction}>
            {solo.closeLabel}
          </button>
        </div>
      ) : (
        (item || !items) && <div className="mt-3 px-1">{another}</div>
      )}
    </div>
  );
}

/** The end of a set: the score, the two things to fix first, then where to go next. */
function Finish({ topic, set, run, more, go, leave, solo }: { topic: TopicSet | null; set: TopicItem[]; run: Run; more: number; go: (to: Run) => void; leave: () => void; solo?: Solo }) {
  const fixes = fixFirst(run, set);
  const [back] = useState(() => readyWord(Date.now(), Date.now()));
  const right = score(run, set);
  // Only questions this device can remember by name come back.
  const missed = set.every((q) => q.id) ? set.length - right : 0;
  return (
    <div className="mt-4">
      <p className="text-lg text-body">
        You got <strong className="tabular-nums text-foreground">{right} out of {set.length}</strong> on the first try.
      </p>

      {fixes.length > 0 ? (
        <>
          <h4 className="mt-8 text-xl font-bold text-foreground">{fixes.length === 2 ? "Fix these two first" : "Fix this first"}</h4>
          <ol className="mt-4 space-y-5">
            {fixes.map(({ item, text }, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden className="w-4 shrink-0 text-lg font-semibold tabular-nums leading-relaxed text-muted-foreground">
                  {i + 1}
                </span>
                <div className="max-w-[56ch]">
                  <p className="text-lg leading-relaxed text-foreground">{text}</p>
                  <p className="mt-1 text-base text-muted-foreground">
                    Question {item.n} in{" "}
                    <a href={item.questionPaper} target="_blank" rel="noopener" className={inlineLink}>
                      {item.paper}
                    </a>
                    {item.page ? `, page ${item.page}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="mt-3 text-lg text-body">Every one right. Nothing to fix in this set.</p>
      )}

      {missed > 0 && (
        <p className="mt-6 text-base text-muted-foreground">
          {missed === 1 ? "The one you missed" : `The ${missed} you missed`} will be {solo?.fromProgress ? "back here" : "on your "}
          {!solo?.fromProgress && (
            <Link prefetch={false} href="/past-papers/progress" className={inlineLink}>
              Progress page
            </Link>
          )}{" "}
          {back}.
        </p>
      )}

      {solo ? (
        <SoloNext solo={solo} total={set.length} right={right} again={() => go(newRun())} />
      ) : (
        <>
          <button type="button" onClick={() => (more ? go(newRun(run.set + 1)) : leave())} className={`mt-8 w-full sm:w-auto ${goldAction}`}>
            {more ? (more === 1 ? "Do the last question" : `Do the next ${more} questions`) : "Choose another topic"}
          </button>
          <div className="mt-4 flex flex-wrap items-center gap-x-6">
            <button type="button" onClick={() => go(newRun(run.set))} className={textAction}>
              Do this set again
            </button>
            {more > 0 && (
              <button type="button" onClick={leave} className={textAction}>
                Choose another topic
              </button>
            )}
            {topic?.all && (
              <Link prefetch={false} href={topic.all} className={textAction}>
                See every past paper question on this topic
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Where to go after a set the page chose: more of this topic, then the next topic. One gold button, never two. */
function SoloNext({ solo, total, right, again }: { solo: Solo; total: number; right: number; again: () => void }) {
  const { left, nextTopic, share } = solo;
  const word = countWord(total);
  const gold = `mt-8 w-full text-center sm:w-auto ${goldAction}`;
  return (
    <>
      {left > 0 ? (
        <button type="button" onClick={solo.onMore} className={gold}>
          {left >= SET_MAX ? "Do ten more" : left === 1 ? "Do the last one" : `Do the last ${left}`}
        </button>
      ) : nextTopic ? (
        <Link prefetch={false} href={nextTopic.href} className={`${gold} py-3`}>
          Next topic: {nextTopic.name}
        </Link>
      ) : (
        <button type="button" onClick={solo.onClose} className={gold}>
          {solo.closeLabel}
        </button>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-6">
        {solo.onWritten && (
          <button type="button" onClick={solo.onWritten} className={textAction}>
            Try a written question
          </button>
        )}
        <button type="button" onClick={again} className={textAction}>
          Do these again
        </button>
        {share && (
          <ShareTen
            url={share.url}
            count={word}
            message={right * 2 >= total ? `I got ${right} out of ${total} on ${share.topic}. Same ${word} questions:` : `${total === 10 ? "Ten" : total} real past paper questions on ${share.topic}:`}
          />
        )}
      </div>
    </>
  );
}
