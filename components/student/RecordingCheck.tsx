"use client";

import { useId, useState } from "react";
import { checkLabel, gradeCheck, type LessonCheck } from "@/lib/recording-check";

const day = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

export function RecordingCheck({ lesson, score, opened, onScore, video, reviewLink }: {
  reviewLink?: (time: string) => React.ReactNode;
  lesson: LessonCheck; score?: number; opened: boolean; onScore: (score: number) => void; video?: React.ReactNode;
}) {
  const id = useId();
  const [review, setReview] = useState<number[] | null>(null);
  return (
    <section className="surface rounded-card p-5 text-ink sm:p-6">
      <p className="text-sm font-semibold text-ink-2">{lesson.level} {lesson.subject}, {day(lesson.date)}{opened ? ", opened" : ""}</p>
      <h2 className="mt-1 text-xl font-bold">{lesson.title}</h2>
      <p className="my-3 text-base text-ink-2">{lesson.summary}</p>
      {video}
      <p className="my-3 text-sm font-semibold" role="status">{checkLabel(score)}</p>
      <details>
        <summary className="cursor-pointer py-3 font-semibold text-brand">{score === undefined ? "Try 3 quick questions" : "Try the questions again"}</summary>
        <form onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const answers = lesson.questions.map((_, i) => Number(data.get(id + i) ?? -1));
          const result = gradeCheck(lesson, answers);
          if (result === null) return;
          setReview(answers);
          onScore(result);
        }}>
          {lesson.questions.map((q, i) => (
            <fieldset key={q.time} className="my-5 min-w-0" disabled={!!review}>
              <legend className="font-semibold">{i + 1}. {q.prompt}</legend>
              {q.options.map((option, j) => (
                <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <input className="size-5 shrink-0 accent-brand" type="radio" required name={id + i} value={j} />
                  {option}
                </label>
              ))}
              <p className="text-sm text-ink-2">{review && <strong>{review[i] === q.answer ? "Right. " : "Not quite. "}{q.why} </strong>}{reviewLink?.(q.time) ?? <>Watch this part ({q.time})</>}</p>
            </fieldset>
          ))}
          <button className="min-h-11 rounded-full bg-brand px-5 font-semibold text-on-brand" type="submit" hidden={!!review}>Check answers</button>
          {review && <button className="min-h-11 font-semibold text-brand" type="reset" onClick={() => setReview(null)}>Try again</button>}
        </form>
      </details>
    </section>
  );
}
