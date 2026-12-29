"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { Solo } from "@/components/tools/TopicPractice";
import { goldAction, quietAction, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import { SET_MAX, asItem, fits, newRun, readSaved, type Reason, type Run, type TopicItem } from "@/lib/mcq-practice";
import { reasonsById } from "@/lib/mcq-reasons";
import type { PageQuestion } from "@/lib/topical";
import { addRecent, clearMissed, isReady, readProgress, useProgress, type Store } from "./progress";
import { countWord } from "./ShareTen";
import { TopicalList, type Kind } from "./TopicalList";

const HASH = "#ten";
/** Fewer different questions than this and there is no run, only the list. */
const FEWEST = 5;

/** One question however many papers it was printed in: every copy's id, and the copy that is shown. */
interface Group {
  ids: string[];
  q: PageQuestion;
}

/** The copy worth showing: with a reason, then with typed wording, then the newest (the page's own order). */
const worth = (q: PageQuestion) => (q.why ? 2 : 0) + (q.text ? 1 : 0);
function group(questions: PageQuestion[]): Group[] {
  const out = new Map<string, Group>();
  for (const q of questions) {
    if (q.kind !== "mcq") continue;
    const key = q.same ?? q.id;
    const g = out.get(key);
    if (!g) out.set(key, { ids: [q.id], q });
    else {
      g.ids.push(q.id);
      if (worth(q) > worth(g.q)) g.q = q;
    }
  }
  return [...out.values()];
}

/** "?ten=w25_13.11,s24_12.10": the questions a friend sent, by series, paper and question. */
const FRIEND = "ten";
const MIN_SENT = 3;
const toLink = (id: string) => id.slice(5).replace("#", ".");

const lastSeen = (g: Group, s: Store) => Math.max(0, ...g.ids.map((id) => s.seen[id] ?? 0));

/**
 * Never tried first (with a reason, then in typed words a phone can show, then the rest), then missed
 * last time, then longest ago. Newest first inside each.
 */
function order(groups: Group[], s: Store): Group[] {
  const place = (g: Group) => (!lastSeen(g, s) ? 3 - worth(g.q) : g.ids.some((id) => s.wrong[id]) ? 4 : 5);
  return groups
    .map((g, i) => ({ g, i, p: place(g), at: lastSeen(g, s) }))
    .sort((a, b) => a.p - b.p || (a.p === 5 ? a.at - b.at : 0) || a.i - b.i)
    .map((x) => x.g);
}

/** Kept for this tab only, so a reload keeps the same ten and the same place in them. */
const keyFor = () => `ht-ten:${window.location.pathname}`;
function keep(ids: string[], run: Run) {
  try {
    sessionStorage.setItem(keyFor(), JSON.stringify({ topic: ids.join(","), run }));
  } catch {
    /* private browsing: the run still works, it starts again after a reload */
  }
}
function kept() {
  try {
    const s = readSaved(sessionStorage.getItem(keyFor()));
    return s && { ids: s.topic.split(","), run: s.run };
  } catch {
    return null;
  }
}

interface TenRun {
  /** A new number for each new set, so the card starts fresh. */
  no: number;
  ids: string[];
  start: Run;
}

/**
 * The top of a topic page: one gold button that runs ten questions in the
 * list's place, one at a time. `children` is what the page puts between the
 * button and the list (the rules and the examiner notes). The practice card is
 * only fetched on the tap; with scripts off the list works as it always did.
 */
export function TopicTen({
  questions,
  hasMcq,
  hasWritten,
  reasons,
  topic,
  topicInText,
  syllabus,
  syllabusName,
  nextTopic,
  children,
}: {
  questions: PageQuestion[];
  hasMcq: boolean;
  hasWritten: boolean;
  reasons?: string;
  topic: string;
  /** The same name inside a sentence: "bank reconciliation". */
  topicInText: string;
  syllabus: string;
  /** "Accounting 7707" */
  syllabusName: string;
  nextTopic?: { href: string; name: string };
  children?: ReactNode;
}) {
  const progress = useProgress();
  const [kind, setKind] = useState<Kind>("all");
  const [open, setOpen] = useState(false);
  const [ten, setTen] = useState<TenRun | null>(null);
  /** The question they stopped at, when a run was left half done. */
  const [stopped, setStopped] = useState(0);
  /** They have answered some of these before, and the ones ready to try again. Looked up on arrival and after a run. */
  const [place, setPlace] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  /** The questions a friend sent, when the address holds some. */
  const [sent, setSent] = useState<string[]>([]);
  const [Card, setCard] = useState<ComponentType<{ solo: Solo }> | null>(null);
  const [failed, setFailed] = useState(false);
  const [why, setWhy] = useState<Map<string, Reason> | null>(null);
  const asked = useRef(false);
  const pushed = useRef(false);
  /** Where the page should land once the run has closed. */
  const land = useRef(false);
  const list = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => group(questions), [questions]);
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const pick = useMemo(() => order(groups, progress).slice(0, SET_MAX), [groups, progress]);

  // One small file, fetched on the first answer and never with the page. No internet: the next answer asks again.
  const needWhy = useCallback(() => {
    if (!reasons || asked.current) return;
    asked.current = true;
    fetch(reasons)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no reasons"))))
      .then((f) => setWhy(reasonsById(f)))
      .catch(() => {
        asked.current = false;
      });
  }, [reasons]);

  const needCard = useCallback(() => {
    setFailed(false);
    import("@/components/tools/TopicPractice").then((m) => setCard(() => m.TopicPractice)).catch(() => setFailed(true));
  }, []);

  const itemOf = useCallback(
    (id: string): TopicItem | null => {
      const q = byId.get(id);
      if (!q) return null;
      return asItem(q, why?.get(id));
    },
    [byId, why],
  );

  const begin = useCallback((ids: string[], start: Run) => setTen((t) => ({ no: (t?.no ?? 0) + 1, ids, start })), []);

  /** After the first answer, the topic joins "Pick up where you left off" on the past papers page. */
  const noted = useRef(false);
  const touched = useCallback(() => {
    if (noted.current) return;
    noted.current = true;
    addRecent({ u: window.location.pathname, c: topic, l: syllabusName });
  }, [topic, syllabusName]);

  /** Shows the run: the one this tab was in the middle of, or a new one. `want` asks for exact questions. */
  const show = useCallback(
    (resume: "unfinished" | "any", want?: string[]) => {
      const was = kept();
      const items = was?.ids.map(itemOf);
      if (was && items?.every((x): x is TopicItem => !!x) && fits(was.run, items) && (resume === "any" || was.run.i < items.length) && (!want || want.join() === was.ids.join())) begin(was.ids, was.run);
      else begin(want ?? pick.map((g) => g.q.id), newRun());
      needCard();
      needWhy();
      setOpen(true);
    },
    [begin, itemOf, needCard, needWhy, pick],
  );

  const start = (want?: string[]) => {
    track("mcq_topic", { syllabus, topic });
    show("unfinished", want);
    // The phone's Back button then returns to the list, not off the site.
    window.history.pushState(null, "", `${window.location.pathname}${window.location.search}${HASH}`);
    pushed.current = true;
  };

  const more = () => {
    const fresh = order(groups, progress).filter((g) => !lastSeen(g, progress));
    begin(fresh.slice(0, SET_MAX).map((g) => g.q.id), newRun());
  };

  const close = (then?: Kind) => {
    if (then) setKind(then);
    land.current = true;
    setOpen(false);
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    pushed.current = false;
  };

  // Back and Forward move between the list and the run.
  useEffect(() => {
    const move = () => {
      if (window.location.hash === HASH) show("any");
      else {
        pushed.current = false;
        setOpen(false);
      }
    };
    window.addEventListener("popstate", move);
    return () => window.removeEventListener("popstate", move);
  }, [show]);

  // A friend's link. Read in the browser, so the page stays the same page for everyone. Bad ids are dropped.
  useEffect(() => {
    const asked = (new URLSearchParams(window.location.search).get(FRIEND) ?? "").split(",").map((x) => `${syllabus}_${x.replace(".", "#")}`);
    const ids = [...new Set(asked)].filter((id) => byId.get(id)?.kind === "mcq").slice(0, SET_MAX);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    if (ids.length >= MIN_SENT) setSent(ids);
  }, [byId, syllabus]);

  // One question is often printed in two or three papers: putting one copy right clears the others.
  useEffect(() => {
    const { seen, wrong } = progress;
    const stale = groups.flatMap((g) => g.ids.filter((id) => wrong[id] && g.ids.some((o) => o !== id && !wrong[o] && (seen[o] ?? 0) > wrong[id])));
    if (stale.length) clearMissed(stale, true);
  }, [groups, progress]);

  // A reload in the middle of a run opens it again. Only once, when the page is first ready.
  const ready = useRef(false);
  useEffect(() => {
    if (ready.current) return;
    ready.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address and what this tab remembers are only known in the browser
    if (window.location.hash === HASH && (groups.length >= FEWEST || kept())) show("any");
  }, [groups, show]);

  useEffect(() => {
    // The floating WhatsApp button would sit over the answers.
    document.documentElement.classList.toggle("pp-practice", open);
    if (!open) {
      const was = kept();
      const now = readProgress();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- what this device remembers is only known in the browser
      setPlace(questions.some((q) => now.seen[q.id]));
      setMissed(groups.filter((g) => g.ids.some((id) => now.wrong[id] && isReady(now.wrong[id], Date.now()))).map((g) => g.q.id));
      setStopped(was && was.run.i > 0 && was.run.i < was.ids.length && was.ids.every((id) => byId.has(id)) ? was.run.i + 1 : 0);
      if (land.current) {
        land.current = false;
        // After the browser has put back its own scroll position.
        const t = setTimeout(() => {
          list.current?.scrollIntoView({ block: "start" });
          list.current?.focus({ preventScroll: true });
        }, 60);
        return () => clearTimeout(t);
      }
    }
    return () => document.documentElement.classList.remove("pp-practice");
  }, [open, byId, groups, questions]);

  const ids = ten?.ids;
  const onRun = useCallback(
    (r: Run) => {
      if (ids) keep(ids, r);
      needWhy();
      if (r.tries.length) touched();
    },
    [ids, needWhy, touched],
  );

  const items = useMemo(() => (ids ?? []).map(itemOf).filter((x): x is TopicItem => !!x), [ids, itemOf]);
  const left = groups.filter((g) => !lastSeen(g, progress) && !g.ids.some((id) => ids?.includes(id))).length;
  const size = Math.min(SET_MAX, groups.length);
  const again = missed.slice(0, SET_MAX);
  const closeLabel = `See all ${questions.length} questions`;

  return (
    <>
      <div hidden={open}>
        {again.length > 0 && !sent.length && (
          <p className="mt-6 flex flex-wrap items-center gap-x-3 text-base text-muted-foreground">
            You missed {missed.length} here last time.
            <button type="button" onClick={() => start(again)} className="min-h-11 font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              {again.length < missed.length ? "Try ten of them again" : again.length === 1 ? "Try it again" : "Try them again"}
            </button>
          </p>
        )}
        {(size >= FEWEST || sent.length > 0) && (
          <div className={again.length > 0 && !sent.length ? "mt-2" : "mt-6"}>
            {sent.length > 0 && <p className="mb-3 text-base text-body">A friend sent you these.</p>}
            <button type="button" onClick={() => start(sent.length ? sent : undefined)} className={cn(goldAction, "w-full px-8 sm:w-auto")}>
              {sent.length ? `Do the same ${countWord(sent.length)} questions` : stopped ? `Carry on from question ${stopped}` : `Do ${countWord(size)} questions`}
            </button>
            <p className="mt-2 text-sm text-muted-foreground">
              One at a time.{pick.filter((g) => g.q.why).length * 2 >= pick.length && " See why after each answer."}
            </p>
          </div>
        )}
        {children}
      </div>

      {open && ten && (
        <div className="mt-8 min-h-[60vh]">
          {Card ? (
            <Card
              key={ten.no}
              solo={{
                items,
                start: ten.start,
                onRun,
                onClose: () => close(),
                closeLabel,
                left,
                onMore: more,
                nextTopic,
                share: items.length >= MIN_SENT ? { url: `${window.location.origin}${window.location.pathname}?${FRIEND}=${items.map((x) => toLink(x.id!)).join(",")}`, topic: topicInText } : undefined,
                onWritten: hasWritten ? () => close("written") : undefined,
              }}
            />
          ) : failed ? (
            <div role="alert">
              <p className="text-base leading-relaxed text-body">The questions did not load. Check your internet, then try again.</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
                <button type="button" onClick={needCard} className={quietAction}>
                  Try again
                </button>
                <button type="button" onClick={() => close()} className={textAction}>
                  {closeLabel}
                </button>
              </div>
            </div>
          ) : (
            <p role="status" className="text-base text-muted-foreground">
              Getting the questions.
            </p>
          )}
        </div>
      )}

      <div ref={list} tabIndex={-1} hidden={open} className="mt-8 scroll-mt-20 outline-none">
        <TopicalList questions={questions} hasMcq={hasMcq} hasWritten={hasWritten} why={why} onAnswer={() => {
            needWhy();
            touched();
          }} onTry={touched} kind={kind} setKind={setKind} place={place} nextTopic={nextTopic} />
      </div>
    </>
  );
}
