"use client";

import { useState } from "react";
import { track } from "@/lib/landing";
import { LETTERS } from "@/lib/mcq-papers";
import { chip as chipClass, goldAction, inlineLink } from "@/components/tools/ToolBits";

export interface TopicItem {
  /** "9708/11, June 2024" */
  paper: string;
  questionPaper: string;
  n: number;
  correct: string;
  note?: string;
}

const bubble =
  "flex h-12 w-12 items-center justify-center rounded-full border border-hairline-strong text-base font-semibold text-foreground transition-colors duration-150 hover:border-white/25 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** One question at a time from real past papers, checked as soon as you answer. */
export function TopicPractice({ topics, syllabus }: { topics: Array<{ topic: string; items: TopicItem[] }>; syllabus: string }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  // Later tries after a wrong first pick (only the first pick is scored).
  const [extra, setExtra] = useState<string[]>([]);

  const items = topics.find((t) => t.topic === topic)?.items ?? [];
  const item = items[i];
  const done = topic !== null && i >= items.length;

  const start = (t: string) => {
    setTopic(t);
    setI(0);
    setPicked(null);
    setExtra([]);
    setRight(0);
    track("mcq_topic", { syllabus, topic: t });
  };
  const solved = !!picked && !!item && (picked === item.correct || extra.includes(item.correct));
  const answer = (l: string) => {
    if (!item) return;
    if (picked) {
      if (solved || l === picked || extra.includes(l)) return;
      setExtra([...extra, l]);
      return;
    }
    setPicked(l);
    if (l === item.correct) setRight((r) => r + 1);
  };
  const next = () => {
    setPicked(null);
    setExtra([]);
    setI((x) => x + 1);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {topics.map((t) => (
          <button key={t.topic} type="button" aria-pressed={topic === t.topic} className={chipClass(topic === t.topic)} onClick={() => start(t.topic)}>
            {t.topic} <span className="font-normal tabular-nums opacity-70">· {t.items.length}</span>
          </button>
        ))}
      </div>

      {item && (
        <div className="pc-surface mt-6 rounded-card p-5 sm:p-6" aria-live="polite">
          <p className="text-sm tabular-nums text-muted-foreground">
            {topic}: {i + 1} of {items.length}
          </p>
          <p className="mt-3 text-lg leading-relaxed text-body">
            Open{" "}
            <a href={item.questionPaper} target="_blank" rel="noopener" className={inlineLink}>
              {item.paper}
            </a>{" "}
            and answer <strong className="text-foreground">Question {item.n}</strong>.
          </p>
          <div role="group" aria-label={`Your answer to question ${item.n}`} className="mt-5 flex gap-3">
            {LETTERS.map((l) => {
              const missed = l !== item.correct && (l === picked || extra.includes(l));
              const live = !picked || (!solved && !missed);
              const shade = live ? "" : solved && l === item.correct ? " border-success bg-success/15 text-success" : missed ? " border-error-x text-error-x line-through decoration-2" : " opacity-50";
              return (
                <button key={l} type="button" disabled={!live} aria-label={`Answer ${l}${missed ? ", not correct" : solved && l === item.correct ? ", correct" : ""}`} className={bubble + shade} onClick={() => answer(l)}>
                  {l}
                </button>
              );
            })}
          </div>
          {picked && !solved && (
            <p className="mt-5 text-base font-semibold text-foreground">{extra.length ? "Not that one either. Keep going." : "Not quite. Try another one."}</p>
          )}
          {solved && (
            <div className="mt-5 text-base leading-relaxed text-body">
              <p className="font-semibold text-foreground">{picked === item.correct ? "Right." : `That's it, ${item.correct}. Your first pick is the one that counts.`}</p>
              {item.note && <p className="mt-2 text-muted-foreground">{item.note}</p>}
              <button type="button" onClick={next} className={`mt-5 ${goldAction}`}>
                {i + 1 < items.length ? "Next question" : "See my score"}
              </button>
            </div>
          )}
        </div>
      )}

      {done && (
        <div className="pc-surface mt-6 rounded-card p-5 sm:p-6">
          <p className="text-lg text-body">
            {topic}: <strong className="text-foreground">{right} out of {items.length}</strong>.
          </p>
          <p className="mt-2 text-base text-muted-foreground">Pick another topic above, or this one again to go back over it.</p>
        </div>
      )}
    </div>
  );
}
