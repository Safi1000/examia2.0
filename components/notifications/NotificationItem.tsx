"use client";

import { useDatabase } from "@/lib/data/store";
import { cohortById, studentById, submissionById, testById, testForStudent } from "@/lib/data/selectors";
import { useAuth } from "@/lib/auth-context";
import { useNow } from "@/hooks/useNow";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Badge, Icon } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  STATUS_LABEL,
  formatDateTime,
  formatTestDuration,
  relativeTime,
  testCountdown,
  testNotificationStatus,
  type TestNotificationStatus,
} from "@/lib/notifications";
import type { Activity, ActivityType } from "@/types";
import { formatWhen } from "@/lib/time";

/** One icon per activity family, reusing the existing Icon set. */
export function ActivityIcon({ type, className }: { type: ActivityType; className?: string }) {
  const cls = className ?? "h-4 w-4";
  switch (type) {
    case "test_updated":
      return <Icon.Edit className={cls} />;
    case "test_started":
    case "test_submitted":
    case "test_completed":
    case "test_created":
    case "test_deleted":
    case "test_reopened":
      return <Icon.Doc className={cls} />;
    case "result_released":
    case "submission_reviewed":
      return <Icon.Check className={cls} />;
    case "announcement_posted":
      return <Icon.Megaphone className={cls} />;
    case "notes_uploaded":
    case "notes_assigned":
    case "notes_accessed":
    case "notes_downloaded":
    case "notes_deleted":
      return <Icon.Doc className={cls} />;
    case "student_joined_class":
    case "student_subject_joined":
    case "student_left_class":
      return <Icon.Users className={cls} />;
    case "well_built":
      return <Icon.Flag className={cls} />;
    default:
      return <Icon.Bell className={cls} />;
  }
}

const STATUS_TONE: Record<TestNotificationStatus, "info" | "success" | "warning" | "neutral"> = {
  upcoming: "info",
  active: "success",
  closing_soon: "warning",
  closed: "neutral",
};

/** What a student reads on the badge: plain words, not the console's. */
const STUDENT_LABEL: Record<TestNotificationStatus, string> = {
  upcoming: "Coming up",
  active: "Open now",
  closing_soon: "Closes soon",
  closed: "Closed",
};

/** Label above a value. */
function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="label-quiet text-ink-3">{label}</dt>
      <dd className="mt-1 truncate text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

/**
 * Date and time through the shared formatWhen, like the Tests page: Pakistan
 * time in Pakistan, and "your time (Pakistan time)" for a phone in the Gulf.
 */
function WhenField({ label, iso }: { label: string; iso: string }) {
  return (
    <div className="min-w-0">
      <dt className="label-quiet text-ink-3">{label}</dt>
      <dd className="mt-1">
        <span className="block text-sm font-semibold text-ink">{formatWhen(iso)}</span>
      </dd>
    </div>
  );
}

/**
 * The rich test panel: schedule, status and countdown.
 *
 * Everything here is derived from the test row against the current time rather
 * than read off the notification, so a card written days ago still shows the
 * right status and an accurate countdown. Re-renders on the useNow tick.
 */
function TestDetails({ testId, updatedAt }: { testId: string; updatedAt?: string }) {
  const db = useDatabase();
  const now = useNow();
  const { session } = useAuth();
  // A student sees their own late window, if Hamza opened one for them.
  const test = testForStudent(db, testId, session?.studentId);

  // The test may have been deleted, or be outside what RLS lets this session
  // read — the notification still stands on its title alone.
  if (!test) return null;

  const status = testNotificationStatus(test.opensAt, test.closesAt, now);
  const countdown = testCountdown(test, now);
  const cohort = cohortById(db, test.cohortId);
  // Class names are mine to manage: a student only needs the subject.
  const student = session?.role === "student";

  return (
    <div className="mt-2.5 overflow-hidden rounded-tile bg-surface-2">
      {/* Header: the test name always shows, whatever the notification is titled. */}
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-3.5 py-2.5">
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
          {updatedAt ? <Icon.Edit className="h-4 w-4 shrink-0 text-ink-3" /> : <Icon.Doc className="h-4 w-4 shrink-0 text-ink-3" />}
          <span className="truncate">{test.title}</span>
        </p>
        <Badge tone={STATUS_TONE[status]} className="shrink-0">
          {(student ? STUDENT_LABEL : STATUS_LABEL)[status]}
        </Badge>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 px-3.5 py-3">
        <Field label="Subject" value={test.subject} />
        {!student && <Field label="Cohort" value={cohort?.name ?? "All cohorts"} />}
        <WhenField label="Starts" iso={test.opensAt} />
        <WhenField label="Closes" iso={test.closesAt} />
        <Field label="Duration" value={formatTestDuration(test.durationMinutes)} />
        {countdown ? (
          <div className="min-w-0">
            <dt className="label-quiet text-ink-3">
              {countdown.label}
            </dt>
            <dd
              className={cn(
                "mt-1 truncate text-sm font-semibold tabular-nums",
                status === "closing_soon" ? "text-warning" : "text-ink",
              )}
            >
              {countdown.value}
            </dd>
          </div>
        ) : (
          <WhenField label="Closed on" iso={test.closesAt} />
        )}
        {/* Only on an edit notification: when the change was actually saved. */}
        {updatedAt && <WhenField label="Updated on" iso={updatedAt} />}
      </dl>

      {updatedAt && (
        <p className="border-t border-hairline px-3.5 py-2 text-sm text-ink-2">
          I changed something in this test. The details above are up to date.
        </p>
      )}

      <div className="flex items-center justify-end border-t border-hairline px-3.5 py-2.5">
        <span className="flex items-center gap-1 text-sm font-semibold text-ink-2">
          {/* The row itself is the click target, so this is a cue, not a button
              nested inside another button. */}
          {status === "closed" ? "View details" : "Open test"}
          <Icon.ChevronRight className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

/**
 * The submission panel, shown to staff when a student hands a test in.
 *
 * Read from the cache by submissionId rather than baked into the notification,
 * for the same reason the test panel is: the grading status moves after the row
 * is written, and a card that says "Submitted" when the result is already out
 * would be worse than no card.
 */
function SubmissionDetails({ submissionId }: { submissionId: string }) {
  const db = useDatabase();
  const submission = submissionById(db, submissionId);

  // Deleted, or outside what RLS lets this session read: the title still stands.
  if (!submission) return null;

  const student = studentById(db, submission.studentId);
  const test = testById(db, submission.testId);
  const cohort = cohortById(db, student?.cohortId ?? null);

  const status =
    submission.status === "released"
      ? { label: "Result released", tone: "info" as const }
      : submission.autoSubmitted
        ? { label: "Handed in when time ran out", tone: "warning" as const }
        : { label: "Handed in", tone: "success" as const };

  // submittedAt is only absent while a paper is still in progress.
  const at = submission.submittedAt;

  return (
    <div className="mt-2.5 overflow-hidden rounded-tile bg-surface-2">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-3.5 py-2.5">
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
          <Icon.Doc className="h-4 w-4 shrink-0 text-ink-3" />
          <span className="truncate">{test?.title ?? "Test submitted"}</span>
        </p>
        <Badge tone={status.tone} className="shrink-0">{status.label}</Badge>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 px-3.5 py-3">
        <Field label="Student" value={student?.username ?? "A removed student"} />
        <Field label="Cohort" value={cohort?.name ?? "None"} />
        <Field label="Subject" value={test?.subject ?? "None"} />
        <Field label="Test" value={test?.title ?? "None"} />
        {student?.email && <Field label="Email" value={student.email} />}
        {at ? <WhenField label="Submitted" iso={at} /> : <Field label="Submitted" value="In progress" />}
      </dl>

      <div className="flex items-center justify-end border-t border-hairline px-3.5 py-2.5">
        <span className="flex items-center gap-1 text-sm font-semibold text-ink-2">
          View paper
          <Icon.ChevronRight className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

/**
 * Deletes still waiting out their Undo. Module level, so a row stays hidden
 * if the bell list closes and opens again in the meantime.
 */
const pendingDelete = new Set<string>();
/** The same time the toast with Undo stays up. */
const UNDO_MS = 7000;

/**
 * A single notification. The bell renders the "compact" variant; /notifications
 * renders "full", which additionally unfolds the rich test panel.
 *
 * Always a <button>: clicking marks as read, which is an action in its own
 * right even for an entry that navigates nowhere. It is only inert — and so
 * disabled, rather than announced as a control that does nothing — once it is
 * both read and unlinked.
 */
export function NotificationItem({
  activity,
  unread,
  variant = "compact",
  onSelect,
  onClear,
  copies = 1,
}: {
  activity: Activity;
  unread: boolean;
  variant?: "compact" | "full";
  /** How many students one note went to (copies folded into this row); 1 shows nothing. */
  copies?: number;
  onSelect: (a: Activity) => void;
  /** Omit to hide the delete affordance entirely. */
  onClear?: (id: string) => void;
}) {
  const now = useNow();
  const full = variant === "full";
  const { toast } = useToast();
  const [, redraw] = useState(0);

  // One tap on the bin hides the row at once; it is only deleted once the Undo has gone.
  function remove() {
    if (!onClear) return;
    const id = activity.id;
    const clear = onClear;
    pendingDelete.add(id);
    redraw((n) => n + 1);
    // Leaving the page (closing the tab or the app) inside the Undo time still deletes it.
    const flush = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      if (!pendingDelete.delete(id)) return;
      clear(id);
    };
    const timer = window.setTimeout(flush, UNDO_MS);
    window.addEventListener("pagehide", flush);
    toast("Notification deleted.", "default", {
      label: "Undo",
      onClick: () => {
        window.clearTimeout(timer);
        window.removeEventListener("pagehide", flush);
        pendingDelete.delete(id);
        redraw((n) => n + 1);
      },
    });
  }

  // A hand-in carries BOTH a testId and a submissionId. It gets the submission
  // panel, not the schedule panel — the reader is staff about to grade it, and
  // the paper's opening time is not what they need. Every other test
  // notification keeps the schedule panel exactly as before.
  const isSubmission =
    !!activity.submissionId &&
    (activity.type === "test_submitted" || activity.type === "test_completed");
  const isTest = !isSubmission && !!activity.testId;

  const body = (
    <>
      <span
        className={cn(
          "mt-0.5 flex shrink-0 items-center justify-center rounded-full bg-surface-2",
          full ? "h-9 w-9" : "h-7 w-7",
          unread ? "text-ink" : "text-ink-3",
        )}
        aria-hidden
      >
        <ActivityIcon type={activity.type} className={full ? "h-5 w-5" : "h-4 w-4"} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "truncate text-base",
              unread ? "font-semibold text-ink" : "font-medium text-ink-2",
            )}
          >
            {activity.title}
          </span>
          {unread && (
            <>
              <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
              <span className="sr-only">, unread</span>
            </>
          )}
        </span>

        {activity.description && (
          <span
            className={cn(
              "mt-0.5 block text-sm text-ink-3",
              full ? "whitespace-pre-wrap break-words" : "truncate",
            )}
          >
            {activity.description}
          </span>
        )}

        {isTest && (
          <TestDetails
            testId={activity.testId!}
            updatedAt={activity.type === "test_updated" ? activity.createdAt : undefined}
          />
        )}
        {isSubmission && <SubmissionDetails submissionId={activity.submissionId!} />}

        {/* Relative stamp, with the exact time on hover as the brief asks. */}
        <span
          className="mt-1 block text-sm text-ink-3 tabular-nums"
          title={formatDateTime(activity.createdAt)}
        >
          {relativeTime(activity.createdAt, now)}
          {copies > 1 && `, sent to ${copies} students`}
        </span>
      </span>
    </>
  );

  const inert = !activity.link && !unread;
  if (pendingDelete.has(activity.id)) return null;

  // The row and the delete control are siblings, not nested: a <button> inside
  // a <button> is invalid, and clicking delete must never also open the link.
  return (
    <div
      className={cn(
        "group relative flex items-start border-b border-hairline transition-colors duration-150 last:border-b-0",
        // Unread: it arrives lit, then the light settles, so what is new is seen (not just different).
        unread && "new-settle bg-white/[0.025]",
        !inert && "hover:bg-surface-2",
      )}
    >
      <button
        type="button"
        disabled={inert}
        onClick={() => onSelect(activity)}
        className={cn(
          "flex min-w-0 flex-1 items-start gap-3 pl-4 text-left",
          onClear ? "pr-1" : "pr-4",
          full ? "py-4" : "py-3",
        )}
      >
        {body}
      </button>

      {onClear && (
        <button
          type="button"
          onClick={remove}
          aria-label={`Delete notification: ${activity.title}`}
          title="Delete notification"
          className={cn(
            "mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3",
            "hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2",
            full ? "mt-2" : "mt-1",
            // Always visible on touch, where there is no hover to reveal it: a
            // tablet is as wide as a laptop, so this asks for a mouse, not a width.
            "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition-opacity [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100",
          )}
        >
          <Icon.Trash className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
