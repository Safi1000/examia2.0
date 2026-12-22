"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Answer, Question } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { Textarea } from "@/components/ui";

/** The task line the hand over adds to a comment. */
export const TASK_LINE = /\n?For next class: .*\.$/;

/** The comment a student gets with their result, saved as it is typed. */
export function CommentBox({ question, answer, submissionId, testId, readOnly, registerFlush }: {
  question: Question;
  answer?: Answer;
  submissionId: string;
  testId: string;
  readOnly: boolean;
  registerFlush: (key: string, flush: () => void) => () => void;
}) {
  const store = useStore();
  const [feedback, setFeedback] = useState(answer?.feedback ?? "");
  const feedbackRef = useRef(feedback);
  // What was last handed to the store (which keeps trying until it lands): a
  // pause, then leaving the box, must not save it twice.
  const savedFeedback = useRef(feedback);
  const fbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushFeedback = useCallback(() => {
    if (fbTimer.current) clearTimeout(fbTimer.current);
    fbTimer.current = null;
    if (feedbackRef.current === savedFeedback.current) return;
    savedFeedback.current = feedbackRef.current;
    // Feedback only: never scores the answer by itself.
    store.gradeAnswer(submissionId, question.id, undefined, feedbackRef.current);
  }, [store, submissionId, question.id]);
  function typeFeedback(v: string) {
    if (readOnly) return;
    setFeedback(v);
    feedbackRef.current = v;
    if (fbTimer.current) clearTimeout(fbTimer.current);
    fbTimer.current = setTimeout(flushFeedback, 700);
  }
  useEffect(() => () => flushFeedback(), [flushFeedback]);
  // Comments already written for this same question on other papers, most
  // used first: one tap drops one in to tweak.
  const db = useDatabase();
  const usedBefore = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of db.submissions) {
      if (s.id === submissionId || s.testId !== testId) continue;
      const text = s.answers.find((a) => a.questionId === question.id)?.feedback?.replace(TASK_LINE, "").trim();
      if (text) count.set(text, (count.get(text) ?? 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([text]) => text);
  }, [db.submissions, submissionId, testId, question.id]);
  // A newer saved comment (fresh data after the saved copy, or written on
  // another device) shows in the box, unless something is being typed here.
  const incomingFeedback = answer?.feedback ?? "";
  useEffect(() => {
    if (incomingFeedback === savedFeedback.current || feedbackRef.current !== savedFeedback.current) return;
    savedFeedback.current = incomingFeedback;
    feedbackRef.current = incomingFeedback;
    setFeedback(incomingFeedback);
  }, [incomingFeedback]);
  useEffect(
    () =>
      registerFlush(`${question.id}-comment`, flushFeedback),
    [registerFlush, question.id, flushFeedback],
  );

  return (
    <div className="space-y-3">
      <Textarea aria-label="Comment" value={feedback} readOnly={readOnly} onChange={(e) => typeFeedback(e.target.value)} onBlur={flushFeedback} placeholder="A short note for the student" className="min-h-20" />
            {!readOnly && usedBefore.some((t) => t !== feedback.trim()) && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Comments used on other papers">
                <span className="text-sm text-ink-3">Used before:</span>
                {usedBefore
                  .filter((t) => t !== feedback.trim())
                  .map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => typeFeedback(t)}
                      title={t}
                      className="h-11 max-w-full truncate rounded-full border border-border px-3.5 text-sm text-ink-2 transition-colors duration-150 hover:border-border-strong hover:text-ink sm:max-w-[18rem]"
                    >
                      {t}
                    </button>
                  ))}
              </div>
            )}
    </div>
  );
}
