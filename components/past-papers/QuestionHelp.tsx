"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { readTopicFile, type Reason, type TopicItem } from "@/lib/mcq-practice";
import { reasonsById } from "@/lib/mcq-reasons";
import type { GuideNote, GuideQuestion } from "@/lib/paper-guide";
import { PaperPicture } from "./Crop";
import { McqText } from "./McqText";
import { recordAnswers, useNight, useProgress } from "./progress";

const link =
  "inline-flex min-h-11 items-center text-left font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

const LETTERS = ["A", "B", "C", "D"];

/** One small file per topic, fetched on the first tap and kept while the page is open. */
interface TopicReasons {
  why: Map<string, Reason>;
  items: TopicItem[];
}
const files = new Map<string, Promise<TopicReasons | null>>();
function load(file: string): Promise<TopicReasons | null> {
  const known = files.get(file);
  if (known) return known;
  const asked = fetch(file)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((f: unknown) => ({ why: reasonsById(f), items: readTopicFile(f) ?? [] }))
    .catch(() => {
      // Forget it, so the next tap tries again. The help shows without the reason meanwhile.
      files.delete(file);
      return null;
    });
  files.set(file, asked);
  return asked;
}

/** Undefined while it loads, null when there is nothing. */
function useReasons(file: string | undefined): TopicReasons | null | undefined {
  const [got, setGot] = useState<{ file: string; data: TopicReasons | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let on = true;
    void load(file).then((data) => on && setGot({ file, data }));
    return () => {
      on = false;
    };
  }, [file]);
  return !file ? null : got?.file === file ? got.data : undefined;
}

/** True when there is something to say about this question. */
export const hasHelp = (q: GuideQuestion) => !!(q.notes.length || q.topic || q.solved || q.seg);

function Notes({ notes }: { notes: GuideNote[] }) {
  if (!notes.length) return null;
  return (
    <section>
      <h4 className="text-sm font-semibold text-muted-foreground">What the examiner saw</h4>
      <ul className="mt-2 space-y-5">
        {notes.map((x, i) => (
          <li key={i}>
            <p>
              {/^\d+$/.test(x.part) ? null : <span className="font-semibold tabular-nums text-foreground">{x.part} </span>}
              {x.issue}
            </p>
            {x.fix && (
              <p className="mt-2 text-foreground">
                <span className="font-semibold">Do this instead:</span> {x.fix}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Why({ reason, chosen, right }: { reason: Reason; chosen?: string; right: string }) {
  return (
    <div className="space-y-3">
      <p>{reason.why}</p>
      {chosen && chosen !== right && reason.not[chosen] && (
        <p>
          <span className="font-semibold text-foreground">Why not {chosen}:</span> {reason.not[chosen]}
        </p>
      )}
      <p className="text-foreground">
        <span className="font-semibold">Remember:</span> {reason.rule}
      </p>
    </div>
  );
}

/** One more question on the same topic, answered right here. */
function Another({ item, night, onNext }: { item: TopicItem; night: boolean; onNext: (() => void) | null }) {
  const [pick, setPick] = useState<string | null>(null);
  if (!item.seg) return null;
  return (
    <div>
      <p className="mb-3 text-sm tabular-nums text-muted-foreground">{`${item.paper}, question ${item.n}`}</p>
      <PaperPicture segs={[item.seg]} night={night} alt={`Question ${item.n} from ${item.paper}`} className="rounded-field" />
      <div role="group" aria-label="Your answer" className="mt-3 flex gap-3">
        {LETTERS.map((L) => {
          const right = !!pick && L === item.correct;
          const missed = pick === L && !right;
          return (
            <button
              key={L}
              type="button"
              disabled={!!pick}
              aria-label={`Answer ${L}${right ? ", correct" : missed ? ", wrong" : ""}`}
              onClick={() => {
                setPick(L);
                if (item.id) recordAnswers([{ id: item.id, right: L === item.correct }]);
              }}
              className={cn(
                "flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                !pick && "bg-white/[0.07] text-foreground hover:bg-white/[0.12]",
                right && "bg-success-soft text-success",
                missed && "bg-white/[0.07] text-error-x",
                pick && !right && !missed && "text-faint",
              )}
            >
              {L}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {pick && (
          <div className="mt-4 space-y-3">
            <p className="font-semibold text-foreground">{pick === item.correct ? "Right." : `Not quite. The answer is ${item.correct}.`}</p>
            {item.reason && <Why reason={item.reason} chosen={pick} right={item.correct} />}
            {onNext && (
              <button type="button" onClick={onNext} className={link}>
                Try one more
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Help with one question: what the examiner saw and what to do instead for a
 * written one, the reason behind the answer for multiple choice, and more
 * questions on the same topic. Each part shows only when the site has it.
 */
export function QuestionHelp({
  q,
  pkey,
  code,
  answer,
  chosen,
  report,
  onPaper,
  onScheme,
}: {
  q: GuideQuestion;
  pkey: string;
  code: string;
  /** Multiple choice: the right letter, "-" removed, "*" everyone gets the mark. */
  answer?: string;
  /** What they chose; "" when they left it blank; undefined when they have not marked this paper here. */
  chosen?: string;
  report: string | null;
  onPaper: (() => void) | null;
  onScheme: (() => void) | null;
}) {
  const [night] = useNight();
  const { seen } = useProgress();
  const topic = useReasons(answer ? q.topic?.why : undefined);
  const [more, setMore] = useState<TopicItem | null>(null);
  const reason = topic?.why.get(`${pkey}#${q.n}`);
  const isLetter = !!answer && LETTERS.includes(answer);
  // A question they have not met yet, with a reason written for it.
  const fresh = (not?: string) => topic?.items.find((x) => x.id && x.seg && x.reason && x.id !== not && !x.id.startsWith(`${pkey}#`) && !seen[x.id]) ?? null;
  const upNext = fresh(more?.id);

  let verdict: ReactNode = null;
  if (answer === "-") verdict = "Cambridge removed this question.";
  else if (answer === "*") verdict = "Everyone gets this mark.";
  else if (isLetter) verdict = chosen === undefined ? `The answer is ${answer}.` : chosen === answer ? `You chose ${answer}. That is right.` : chosen ? `You chose ${chosen}. The answer is ${answer}.` : `You left this blank. The answer is ${answer}.`;

  const inTopic = q.topic && q.topic.count > 1 ? q.topic : null;
  return (
    <div className="space-y-6 text-base leading-relaxed text-body">
      {q.seg &&
        (q.text && isLetter ? (
          <McqText text={q.text} n={q.n} correct={answer} wrong={chosen && chosen !== answer ? [chosen] : []} out onPick={() => {}} />
        ) : (
          <div>
            <PaperPicture segs={[q.seg]} night={night} alt={`Question ${q.n} from ${code}`} className="rounded-field" />
          </div>
        ))}
      {verdict && (
        <div aria-live="polite">
          <p className="font-semibold text-foreground">{verdict}</p>
          {topic === undefined ? <p className="mt-2 text-muted-foreground">Loading the reason…</p> : reason && isLetter ? <div className="mt-2"><Why reason={reason} chosen={chosen} right={answer!} /></div> : null}
        </div>
      )}
      <Notes notes={q.notes} />
      {more && <Another key={more.id} item={more} night={night} onNext={upNext ? () => setMore(upNext) : null} />}
      <ul>
        {!more && upNext && (
          <li>
            <button type="button" onClick={() => setMore(upNext)} className={link}>
              Try another like this
            </button>
          </li>
        )}
        {q.solved && (
          <li>
            <Link prefetch={false} href={q.solved} className={link}>
              See it solved
            </Link>
          </li>
        )}
        {inTopic && (
          <li>
            <Link prefetch={false} href={`${inTopic.href}?paper=${answer ? "mcq" : "written"}`} className={link}>
              {`More on ${inTopic.name}, ${inTopic.count} questions`}
            </Link>
          </li>
        )}
        {onScheme && (
          <li>
            <button type="button" onClick={onScheme} className={link}>
              See the mark scheme for this question
            </button>
          </li>
        )}
        {onPaper && (
          <li>
            <button type="button" onClick={onPaper} className={link}>
              See it in the paper
            </button>
          </li>
        )}
        {report && q.notes.length > 0 && (
          <li>
            <Link prefetch={false} href={report} className={link}>
              Read the examiner report
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
}
