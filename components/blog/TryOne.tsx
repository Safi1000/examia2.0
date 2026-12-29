"use client";

/**
 * One real exam question inside an article or a key term page, answered on the page. Where the wording is typed the
 * reader taps the answer itself; the rest are pictures of the official paper with A to D under
 * them. Same rules and words as the topic practice (components/tools/TopicPractice.tsx), three
 * questions at most. Which questions, and where: lib/article-question.ts. Nothing is fetched but
 * the pictures.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PaperPicture } from "@/components/past-papers/Crop";
import { McqText } from "@/components/past-papers/McqText";
import { recordAnswers, useNight } from "@/components/past-papers/progress";
import { goldAction, inlineLink, quietAction, textAction } from "@/components/tools/ToolBits";
import type { ArticleQuestions } from "@/lib/article-question";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import { SHOWN, firstRight, newRun, next, pick, score, solved, type Run } from "@/lib/mcq-practice";
import { paperImgSrc } from "@/lib/paper-files";

const LETTERS = ["A", "B", "C", "D"];

const bubble =
  "flex h-12 w-12 items-center justify-center rounded-full border text-base font-semibold transition-colors duration-150 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** "0455/13, October/November 2024" as a student says it: "0455 Paper 13, October/November 2024". */
const paperName = (paper: string) => paper.replace("/", " Paper ");

export function TryOne({ slug, questions, heading = "Try a real exam question" }: { slug: string; questions: ArticleQuestions; heading?: string }) {
  const { items, more, written } = questions;
  const [run, setRun] = useState<Run>(newRun);
  const [night] = useNight();
  const box = useRef<HTMLElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);

  // A new question starts at its top, and a screen reader hears which one it is.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const top = box.current?.getBoundingClientRect().top ?? 0;
    if (top < 88) box.current?.scrollIntoView({ block: "start" });
    label.current?.focus({ preventScroll: true });
  }, [run.i]);

  if (written)
    return (
      <section aria-labelledby="try-one" className="my-14 scroll-mt-28">
        <h2 id="try-one" className="scroll-mt-28 text-2xl font-bold leading-tight text-foreground md:text-3xl">
          {heading}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{paperName(written.label)}</p>
        <PaperPicture segs={[written.seg]} night={night} alt={written.label} className="-mx-5 mt-4 sm:mx-0 sm:rounded-field" />
        <p className="mt-2 text-base">
          <Link prefetch={false} href={written.markScheme} className={cn("inline-flex min-h-11 items-center", inlineLink)}>
            See the mark scheme
          </Link>
        </p>
      </section>
    );

  const item = items[run.i];
  if (!item?.seg) return null;
  const tries = run.tries[run.i] ?? "";
  const out = solved(item, tries);
  const wrong = [...tries].filter((l) => l !== item.correct && l !== SHOWN);
  const last = run.i === items.length - 1;

  const answer = (l: string) => {
    if (pick(run, items, l) === run) return;
    if (!tries) {
      if (item.id) recordAnswers([{ id: item.id, right: l === item.correct }]);
      track("article_question", { slug });
      // The next picture, if there is one, is fetched while they read the reason.
      const after = items[run.i + 1];
      const coming = after?.text ? undefined : after?.seg?.img;
      if (coming) new Image().src = paperImgSrc(coming, 0);
    }
    setRun((r) => pick(r, items, l));
  };

  return (
    <section ref={box} aria-labelledby="try-one" className="my-14 scroll-mt-28">
      <h2 id="try-one" className="scroll-mt-28 text-2xl font-bold leading-tight text-foreground md:text-3xl">
        {heading}
      </h2>
      <p ref={label} tabIndex={-1} className="mt-2 text-sm text-muted-foreground outline-none">
        Question {item.n}, {paperName(item.paper)}
      </p>

      {item.text ? (
        <div className="mt-5">
          <McqText key={run.i} text={item.text} n={item.n} correct={item.correct} wrong={wrong} out={out} onPick={answer} />
        </div>
      ) : (
        <>
          {/* Edge to edge on a phone: the paper's own print is small, so it gets the whole width. */}
          <PaperPicture key={run.i} segs={[item.seg]} night={night} alt={`Question ${item.n} from ${paperName(item.paper)}`} className="-mx-5 mt-4 sm:mx-0 sm:rounded-field" />
          <div role="group" aria-label="Your answer" className="mt-5 flex gap-3">
            {LETTERS.map((l) => {
              const missed = wrong.includes(l);
              const right = out && l === item.correct;
              return (
                <button
                  key={l}
                  type="button"
                  disabled={out || missed}
                  aria-label={`Answer ${l}${missed ? ", not correct" : right ? ", correct" : ""}`}
                  onClick={() => answer(l)}
                  className={cn(
                    bubble,
                    right
                      ? "border-success bg-success/15 text-success"
                      : missed
                        ? "border-error/60 text-error line-through decoration-2"
                        : out
                          ? "border-hairline text-faint"
                          : "border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]",
                  )}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div aria-live="polite">
        {tries && (
          <div className="mt-6 space-y-3 text-base leading-relaxed text-body">
            <p className="text-lg font-semibold text-foreground">
              {!out
                ? wrong.length > 1
                  ? "Not that one either. Keep going."
                  : "Not quite. Try another one."
                : firstRight(item, tries)
                  ? "Right."
                  : tries.includes(SHOWN)
                    ? `The answer is ${item.correct}.`
                    : `That's it, ${item.correct}.`}
            </p>
            {out && item.reason && <p>{item.reason.why}</p>}
            {wrong.map((l) =>
              item.reason?.not[l] ? (
                <p key={l} className="text-muted-foreground">
                  <strong className="font-semibold text-foreground">Why not {l}:</strong> {item.reason.not[l]}
                </p>
              ) : null,
            )}
            {out && item.reason && (
              <p className="text-foreground">
                <strong className="font-semibold">Remember:</strong> {item.reason.rule}
              </p>
            )}
            {out && last && items.length > 1 && (
              <p className="pt-3 text-lg text-foreground">
                You got {score(run, items)} of {items.length} on the first try.
              </p>
            )}
          </div>
        )}
      </div>

      {tries && !out && (
        <button type="button" onClick={() => answer(SHOWN)} className={cn("mt-2", textAction)}>
          Show me the answer
        </button>
      )}
      {out && !last && (
        <button
          type="button"
          onClick={() => {
            moved.current = true;
            setRun((r) => next(r, items));
          }}
          className={cn("mt-6 w-full sm:w-auto", quietAction)}
        >
          Another one
        </button>
      )}
      {out && last && more && (
        <Link prefetch={false} href={more.href} className={cn("mt-6 w-full sm:w-auto", goldAction)}>
          {/* A count in the hundreds reads as a wall, not an invitation. */}
          {more.count > 100 ? "Do more on this topic" : `Do ${more.count} more on this topic`}
        </Link>
      )}
    </section>
  );
}
