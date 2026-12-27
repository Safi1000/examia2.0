"use client";

import Link from "next/link";
import type { Submission, Test } from "@/types";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { testWindow, formatRelative, formatWhen } from "@/lib/time";
import { gradeSubmission } from "@/lib/grading";
import { FocusOnThis } from "@/components/student/FocusOnThis";
import { AddToCalendar } from "@/components/student/AddToCalendar";
import { useAuth } from "@/lib/auth-context";
import { useDatabase } from "@/lib/data/store";
import { studentById } from "@/lib/data/selectors";
import { reopenLink } from "@/lib/home-rows";
import { useReopenAsk } from "@/hooks/useReopenAsk";

/**
 * A missed test: one tap opens WhatsApp to Hamza with the ask already written,
 * so a lost test can still be sat (Hamza reopens it for one student). The
 * number is the site's own contact number, the one the landing page uses.
 */
function AskToReopen({ id, title }: { id: string; title: string }) {
  const ask = useReopenAsk();
  const { session } = useAuth();
  const db = useDatabase();
  const me = session?.studentId ? studentById(db, session.studentId) : null;
  return (
    <a href={reopenLink(title, me?.username ?? "")} onClick={() => ask({ id, title })} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline sm:min-h-0">
      Ask me to reopen it
    </a>
  );
}

export function TestCard({
  test,
  submission,
  nowMs,
  lead = true,
  calendar = false,
}: {
  test: Test;
  submission: Submission | null;
  nowMs: number;
  /** The one gold button on the page; other open tests get a quiet one. */
  lead?: boolean;
  /** A test still to open: offer "Add to calendar" inside the card. */
  calendar?: boolean;
}) {
  const window = testWindow(test.opensAt, test.closesAt, nowMs);
  const released = submission?.status === "released";
  const submitted = submission?.status === "submitted";
  const result = released && submission ? gradeSubmission(test, submission) : null;
  // Under a day left reads as urgent.
  const closingSoon = window === "open" && +new Date(test.closesAt) - nowMs < 24 * 3600 * 1000;

  // Open rows on the page, no box (portal polish, Dec 2026): one gold Start on the lead test,
  // quiet words on the rest, and a marked test leads with its grade.
  const facts = (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-3 tabular-nums">
      <span>{test.subject}</span>
      <span>{test.durationMinutes} min</span>
      {/* Questions stay hidden until a test opens: don't show "0 questions". */}
      {test.questions.length > 0 && <span>{test.questions.length} {test.questions.length === 1 ? "question" : "questions"}</span>}
    </p>
  );
  const quietWord = "inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink-2";

  // Marked: the whole row opens the result, with the grade first.
  if (released && result) {
    return (
      <Link href={`/results/${test.id}`} className="row-link -mx-5 flex min-h-16 items-center gap-4 rounded-tile px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-brand sm:-mx-6 sm:px-6">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hairline-strong text-lg font-bold text-ink">{result.letter}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-snug text-ink">{test.title}</span>
          <span className="mt-0.5 block text-sm text-ink-3 tabular-nums">
            <span className="sr-only">Grade {result.letter}, </span>
            {result.awarded} of {result.total}, {test.subject}
          </span>
        </span>
        <span className={quietWord}>
          <span className="max-sm:sr-only">View result</span> <Icon.ChevronRight className="h-4 w-4" />
        </span>
      </Link>
    );
  }

  // Open and not sat yet. The lead test carries the gold button (and Focus beside it).
  if (window === "open" && !submission) {
    const closes = (
      <span className={closingSoon ? "font-semibold text-ink" : undefined}>
        {test.reopened ? "Opened for you, closes" : "Closes"} {formatRelative(test.closesAt, nowMs)}
      </span>
    );
    if (!lead) {
      return (
        <Link href={`/test/${test.id}`} className="row-link -mx-5 flex min-h-16 items-center gap-4 rounded-tile px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-brand sm:-mx-6 sm:px-6">
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-snug text-ink">{test.title}</span>
            <span className="mt-0.5 block text-sm text-ink-3 tabular-nums">{closes}, {test.durationMinutes} min</span>
          </span>
          <span className={quietWord}>
            Start <Icon.ChevronRight className="h-4 w-4" />
          </span>
        </Link>
      );
    }
    return (
      <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug text-ink">{test.title}</h3>
          {facts}
          <p className="mt-0.5 text-sm text-ink-2 tabular-nums">{closes}</p>
        </div>
        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          <FocusOnThis kind="test" title={test.title} subject={test.subject} />
          <Link href={`/test/${test.id}`} className={buttonClasses({ variant: "primary", className: "flex-1 sm:flex-none" })}>
            Start test
          </Link>
        </div>
      </div>
    );
  }

  // Still to open, handed in and waiting, or closed without an attempt.
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold leading-snug text-ink">{test.title}</h3>
        {facts}
        {window === "future" && calendar && (
          <div className="mt-2">
            <AddToCalendar test={test} />
          </div>
        )}
        {window === "closed" && !submission && <AskToReopen id={test.id} title={test.title} />}
      </div>
      <p className="shrink-0 pt-0.5 text-right text-sm text-ink-2 tabular-nums">
        {window === "future" && <>Opens {formatWhen(test.opensAt)}</>}
        {submitted && (
          <>
            Handed in
            <span className="block text-ink-3">I&apos;ll mark it soon.</span>
          </>
        )}
        {window === "closed" && !submission && (
          <>
            Closed
            <span className="block text-ink-3">Not attempted</span>
          </>
        )}
      </p>
    </div>
  );
}
