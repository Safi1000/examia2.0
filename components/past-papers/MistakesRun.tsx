"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { QuestionById } from "@/app/api/questions/route";
import type { Solo } from "@/components/tools/TopicPractice";
import { goldAction, quietAction, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";
import { SET_MAX, asItem, newRun, type Reason, type TopicItem } from "@/lib/mcq-practice";
import { reasonsById } from "@/lib/mcq-reasons";
import { clearMissed, isReady, readyWord, useProgress } from "./progress";
import { questionAnchor } from "./TopicalList";

const HASH = "#again";

/** The questions behind some ids, in the order asked. Ones the site no longer has come off the missed list. */
async function fetchQuestions(ids: string[]): Promise<QuestionById[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  try {
    // Sorted, so the same ten are always the same address.
    const res = await fetch(`/api/questions?ids=${ids.toSorted().map(encodeURIComponent).join(",")}`, { signal: stop.signal });
    const got = res.ok ? ((await res.json()) as { questions?: QuestionById[] }).questions : null;
    if (!Array.isArray(got)) throw new Error("no questions");
    const known = new Map(got.map((q) => [q.id, q]));
    clearMissed(ids.filter((id) => !known.has(id)));
    return ids.flatMap((id) => known.get(id) ?? []);
  } finally {
    clearTimeout(timer);
  }
}

/** The reason behind each answer, from the small files of the topics these questions come from. */
async function fetchReasons(questions: QuestionById[]): Promise<Map<string, Reason>> {
  const files = [...new Set(questions.flatMap((q) => q.reasons ?? []))];
  const parts = await Promise.all(
    files.map((f) =>
      fetch(f)
        .then((r) => (r.ok ? r.json() : null))
        .then(reasonsById)
        .catch(() => new Map<string, Reason>()),
    ),
  );
  return new Map(parts.flatMap((m) => [...m]));
}

/**
 * "4 to try again" on the Progress page: the multiple choice questions this device remembers as
 * missed, oldest first, in the same card as the topic pages. Right takes one off the list, wrong
 * keeps it. Written ones are listed with a link back to where they are. Nothing is ever sent
 * except the question numbers.
 */
export function MistakesRun({ papers, open, setOpen }: { papers: Map<string, { c: string; u: string; mcq: boolean }>; /** The run is on: the page hides everything else. */ open: boolean; setOpen: (open: boolean) => void }) {
  const { wrong, fixed } = useProgress();
  const [now, setNow] = useState(0);
  const [asked, setAsked] = useState<string[]>([]);
  const [no, setNo] = useState(0);
  const [questions, setQuestions] = useState<QuestionById[] | null>(null);
  const [why, setWhy] = useState<Map<string, Reason> | null>(null);
  const [failed, setFailed] = useState(false);
  const [Card, setCard] = useState<ComponentType<{ solo: Solo }> | null>(null);
  const pushed = useRef(false);
  const top = useRef<HTMLHeadingElement>(null);
  const closing = useRef(false);

  const { ready, resting, written } = useMemo(() => {
    const ids = Object.keys(wrong).filter((id) => papers.has(id.split("#")[0])).sort((a, b) => wrong[a] - wrong[b]);
    const mcq = ids.filter((id) => papers.get(id.split("#")[0])?.mcq);
    return {
      ready: mcq.filter((id) => isReady(wrong[id], now)),
      resting: mcq.filter((id) => !isReady(wrong[id], now)),
      written: ids.filter((id) => !papers.get(id.split("#")[0])?.mcq),
    };
  }, [wrong, papers, now]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the time is only known in the browser
    if (!open) setNow(Date.now());
    document.documentElement.classList.toggle("pp-practice", open);
    if (!open && closing.current) {
      closing.current = false;
      const t = setTimeout(() => {
        window.scrollTo(0, 0);
        top.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(t);
    }
    return () => document.documentElement.classList.remove("pp-practice");
  }, [open]);

  const load = useCallback((ids: string[]) => {
    setAsked(ids);
    setQuestions(null);
    setWhy(null);
    setFailed(false);
    Promise.all([fetchQuestions(ids), import("@/components/tools/TopicPractice")])
      .then(([got, m]) => {
        setCard(() => m.TopicPractice);
        setQuestions(got);
        setNo((x) => x + 1);
        void fetchReasons(got).then(setWhy);
      })
      .catch(() => setFailed(true));
  }, []);

  const start = (ids: string[]) => {
    load(ids.slice(0, SET_MAX));
    setOpen(true);
    // The phone's Back button then returns to the progress page.
    window.history.pushState(null, "", `${window.location.pathname}${HASH}`);
    pushed.current = true;
  };
  const close = () => {
    closing.current = true;
    if (pushed.current) window.history.back();
    else setOpen(false);
  };

  useEffect(() => {
    const move = () => {
      if (window.location.hash === HASH) return;
      closing.current = true;
      pushed.current = false;
      setOpen(false);
    };
    // A reload in the middle: every answer so far is already saved, so the page starts plain.
    if (window.location.hash === HASH) window.history.replaceState(null, "", window.location.pathname);
    window.addEventListener("popstate", move);
    return () => window.removeEventListener("popstate", move);
  }, [setOpen]);

  const items = useMemo(() => (questions ?? []).map((q) => asItem(q, why?.get(q.id))).filter((x): x is TopicItem => !!x), [questions, why]);
  const [start0] = useState(newRun);
  const onRun = useCallback(() => {}, []);
  const more = ready.filter((id) => !asked.includes(id));

  if (open)
    return (
      <div className="min-h-[60vh]">
        {questions && Card && items.length > 0 ? (
          <Card key={no} solo={{ items, start: start0, onRun, onClose: close, closeLabel: "Back to my progress", left: more.length, onMore: () => load(more.slice(0, SET_MAX)), fromProgress: true }} />
        ) : failed || questions ? (
          <div role="alert">
            <p className="text-base leading-relaxed text-body">{failed ? "The questions did not load. Check your internet, then try again." : "These questions are not on the site any more, so I took them off your list."}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              {failed && (
                <button type="button" onClick={() => load(asked)} className={quietAction}>
                  Try again
                </button>
              )}
              <button type="button" onClick={close} className={textAction}>
                Back to my progress
              </button>
            </div>
          </div>
        ) : (
          <p role="status" className="text-base text-muted-foreground">
            Getting the questions.
          </p>
        )}
      </div>
    );

  if (!now) return null;
  const clear = !ready.length && !resting.length && !written.length;
  if (clear && !fixed) return null;
  const later = resting.length ? readyWord(Math.max(...resting.map((id) => wrong[id])), now) : "";

  return (
    <section aria-labelledby="again-h">
      <h2 id="again-h" ref={top} tabIndex={-1} className={cn("font-bold text-foreground outline-none", clear ? "sr-only" : "text-2xl")}>
        {ready.length ? `${ready.length} to try again` : resting.length ? `${resting.length} to try again ${later}` : "To try again"}
      </h2>
      {clear && <p className="text-lg text-body">Nothing to fix. Everything you missed, you have now got right.</p>}
      {ready.length > 0 && (
        <>
          <p className="mt-1 text-base text-muted-foreground">
            {ready.length === 1 ? "You missed this one. Get it right and it leaves the list." : "You missed these. Get one right and it leaves the list."}
            {resting.length > 0 && ` ${resting.length} more ${later}.`}
          </p>
          <button type="button" onClick={() => start(ready)} className={cn(goldAction, "mt-4 w-full px-8 sm:w-auto")}>
            {ready.length > SET_MAX ? "Try the first ten now" : ready.length === 1 ? "Try it now" : "Try them now"}
          </button>
        </>
      )}
      {!ready.length && resting.length > 0 && (
        <button type="button" onClick={() => start(resting)} className={cn(textAction, "underline")}>
          {resting.length > SET_MAX ? "Try the first ten now anyway" : resting.length === 1 ? "Try it now anyway" : "Try them now anyway"}
        </button>
      )}
      {written.length > 0 && <Written ids={written.slice(0, SET_MAX)} papers={papers} alone={!ready.length && !resting.length} />}
    </section>
  );
}

/** Missed written questions, each a link to its place on the topic page. Without internet, to the paper it is in. */
function Written({ ids, papers, alone }: { ids: string[]; papers: Map<string, { c: string; u: string }>; alone: boolean }) {
  const [found, setFound] = useState<Map<string, QuestionById> | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    fetchQuestions(key.split(","))
      .then((qs) => live && setFound(new Map(qs.map((q) => [q.id, q]))))
      .catch(() => live && setFound(new Map()));
    return () => {
      live = false;
    };
  }, [key]);
  return (
    <div className={alone ? "mt-1" : "mt-6"}>
      <p className="text-base text-muted-foreground">Written questions where you missed some marks:</p>
      <ul className="mt-1">
        {ids.map((id) => {
          const [paper, n] = id.split("#");
          const at = papers.get(paper);
          const q = found?.get(id);
          return (
            <li key={id}>
              <Link prefetch={false} href={q ? `${q.topicHref}#${questionAnchor(id)}` : (at?.u ?? "/past-papers")} className="group flex min-h-12 flex-wrap items-center gap-x-3 py-1.5 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                <span className="font-semibold tabular-nums text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 group-hover:decoration-foreground">
                  {at?.c}, question {n}
                </span>
                {q && <span className="text-sm text-muted-foreground">{q.topic}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
