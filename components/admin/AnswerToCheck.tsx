"use client";

import type { Go } from "@/lib/fix-loop";
import type { FixQuestion } from "@/lib/fix-server";
import { directPaperPdf } from "@/lib/paper-files";
import { PaperText } from "@/components/PaperText";
import { PageStack } from "@/components/PageStack";

/** A written answer from the fix loop: the question, the photo, and the mark scheme to check it against. */
export function AnswerToCheck({ go, question: q }: { go: Go; question?: FixQuestion }) {
  return (
    <div className="mb-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
      <div>
        <p className="mb-2 text-sm font-semibold text-ink-3">Question</p>
        {q ? (
          <>
            {q.story && <PaperText text={q.story} className="mb-3 text-sm leading-relaxed text-ink-2" />}
            <PaperText text={q.text ?? ""} className="text-base font-semibold leading-relaxed text-ink" />
            <p className="mt-2 text-sm text-ink-3">{q.marks} marks. Cambridge {q.c}, question {q.label}</p>
            <a href={directPaperPdf(q.ms ?? "")} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">Open the mark scheme</a>
          </>
        ) : (
          <p className="text-sm text-ink-2">The question didn&apos;t load. Open the page again.</p>
        )}
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-ink-3">Answer</p>
        <PageStack urls={go.photos ?? []} label="Answer" />
      </div>
    </div>
  );
}
