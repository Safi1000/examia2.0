"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Annotation, Annotations, Answer, Question, Submission, Test } from "@/types";
import { useStore } from "@/lib/data/store";
import { AnnotatorModal } from "@/components/Annotator";
import { Icon } from "@/components/ui";
import { cn } from "@/lib/cn";

const NONE: Annotations = {};

/** Right of the marking screen: the student's answer, ready for the pen. */
export function AnswerPane({ question, answer, photos, submissionId, released, failed, onRetry, registerFlush, onSeen, onStamps }: {
  question: Question;
  answer?: Answer;
  photos: string[];
  submissionId: string;
  released: boolean;
  /** The saved markings couldn't be read. */
  failed: boolean;
  onRetry: () => void;
  registerFlush: (key: string, flush: () => void) => () => void;
  onSeen: (pages: number[]) => void;
  onStamps?: (sum: number, before: number, stamps: number) => void;
}) {
  const store = useStore();
  // Saved markings must be here before any can be drawn: a save writes the whole set.
  const ready = store.strokesReady(submissionId);
  if (question.type !== "photo") {
    return <div className="h-full overflow-auto whitespace-pre-wrap break-words p-4 text-base leading-relaxed text-ink">{answer?.text?.trim() || <span className="text-ink-3">No answer given</span>}</div>;
  }
  if (!photos.length) return <p className="p-4 text-base text-ink-3">No photo handed in</p>;
  if (!ready) {
    return failed ? (
      <p className="p-4 text-base text-ink-2">Your earlier markings didn&apos;t load. <button type="button" onClick={onRetry} className="min-h-11 font-semibold text-ink underline underline-offset-4">Try again</button></p>
    ) : (
      <div className="h-full p-2"><div className="skeleton h-full w-full rounded-lg" aria-busy="true" aria-label="Opening the answer" /></div>
    );
  }
  return <Pages {...{ question, photos, submissionId, released, registerFlush, onSeen, onStamps }} saved={answer?.annotations ?? NONE} />;
}

function Pages({ question, photos, submissionId, released, registerFlush, onSeen, onStamps, saved }: {
  question: Question;
  photos: string[];
  submissionId: string;
  released: boolean;
  registerFlush: (key: string, flush: () => void) => () => void;
  onSeen: (pages: number[]) => void;
  onStamps?: (sum: number, before: number, stamps: number) => void;
  saved: Annotations;
}) {
  const store = useStore();
  // One pause per page: a scribble is a single write, and the next page never cancels the last one's save.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, Annotation[]>());
  // Each page as last handed to the store, to tell what was rubbed out here (strokes made on another device are kept).
  const lastSent = useRef(new Map(Object.entries(saved)));
  const send = useCallback(
    (url: string, shapes: Annotation[]) => {
      const keep = new Set(shapes.map((s) => s.id));
      const erased = (lastSent.current.get(url) ?? []).filter((s) => !keep.has(s.id)).map((s) => s.id);
      lastSent.current.set(url, shapes);
      store.saveAnnotations(submissionId, question.id, url, shapes, erased);
    },
    [store, submissionId, question.id],
  );
  const flush = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pending.current.forEach((shapes, url) => send(url, shapes));
    pending.current.clear();
  }, [send]);
  useEffect(() => () => flush(), [flush]);
  useEffect(() => registerFlush(`${question.id}-ink`, flush), [registerFlush, question.id, flush]);
  function save(url: string, shapes: Annotation[]) {
    clearTimeout(timers.current.get(url));
    pending.current.set(url, shapes);
    timers.current.set(url, setTimeout(() => {
      pending.current.delete(url);
      send(url, shapes);
    }, 500));
  }
  return <AnnotatorModal inline urls={photos} initial={saved} onChange={save} onMarksTotal={onStamps} onSeen={onSeen} readOnly={released} />;
}

/** The multiple choice answers, already marked. */
export function ChoiceList({ test, submission }: { test: Test; submission: Submission }) {
  return (
    <ul className="space-y-4">
      {test.questions.map((q, i) => {
        if (q.type !== "mcq") return null;
        const a = submission.answers.find((x) => x.questionId === q.id), right = a?.selectedIndex === q.correctIndex;
        return (
          <li key={q.id} className="text-base">
            <p className="font-medium text-ink"><span className="mr-2 text-ink-3">{i + 1}</span>{q.prompt}</p>
            <p className={cn("mt-1 flex items-start gap-2", right ? "text-success" : "text-error")}>
              {right ? <Icon.Check className="mt-1 h-4 w-4 shrink-0" /> : <Icon.Close className="mt-1 h-4 w-4 shrink-0" />}
              <span>{a?.selectedIndex == null ? "No answer" : q.options[a.selectedIndex]}{!right && <span className="text-ink-2">. Right answer: {q.options[q.correctIndex]}</span>}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
