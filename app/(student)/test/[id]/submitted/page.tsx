"use client";

import Link from "next/link";
import { DrawnTick, Odometer } from "@/components/ui/Motion";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useDatabase } from "@/lib/data/store";
import { studentById, testById, submissionFor, submissionsForStudent } from "@/lib/data/selectors";
import type { Database } from "@/lib/data/seed";
import { Card, Badge, Icon, EmptyState } from "@/components/ui";
import { nextOpenTest } from "@/components/student/StudyCoach";
import { buttonClasses } from "@/components/ui/Button";
import { formatDuration, formatTimestamp } from "@/lib/time";
import { displayName } from "@/lib/display-name";
import { waTextLink } from "@/lib/landing";

export default function SubmittedPage() {
  const params = useParams();
  const id = String(params.id);
  const { session } = useAuth();
  const db = useDatabase();

  const student = session?.studentId ? studentById(db, session.studentId) : null;
  const test = testById(db, id);
  const submission = student && test ? submissionFor(db, student.id, test.id) : null;

  if (!student || !test || !submission) {
    return (
      <div className="mx-auto max-w-md px-5 pb-16 pt-12">
        <EmptyState
          icon={<Icon.Doc />}
          title="Nothing handed in yet"
          message="Open the test from Study to start it."
          action={<Link href="/study" className={buttonClasses({ fullWidth: true })}>Go to your tests</Link>}
        />
      </div>
    );
  }

  const days = usualTurnaround(db, student.id);
  const next = nextOpenTest(db, student, test.id);

  const answered = submission.answers.filter((a) =>
    a.type === "mcq" ? typeof a.selectedIndex === "number" : a.type === "text" ? !!a.text?.trim() : !!(a.photoUrls?.length || a.photoDataUrl),
  ).length;

  // Photos are the part that goes wrong: say exactly how many pages arrived.
  const photoTest = submission.answers.length > 0 && test.questions.some((q) => q.type === "photo");
  const pagesIn = submission.answers.reduce((n, a) => n + (a.photoUrls?.length ?? (a.photoDataUrl ? 1 : 0)), 0);

  // Which photo questions came in with nothing. Said plainly, with one tap to
  // tell me: a tick and "Done." over an empty paper hid the problem until it was marked.
  const noPages = photoTest
    ? test.questions.flatMap((q, i) => {
        const a = submission.answers.find((x) => x.questionId === q.id);
        return q.type === "photo" && !(a?.photoUrls?.length || a?.photoDataUrl) ? [i + 1] : [];
      })
    : [];
  const lost = noPages.length > 0;
  const photoCount = test.questions.filter((q) => q.type === "photo").length;
  const which = noPages.length === photoCount ? "" : ` for question ${noPages.length === 1 ? noPages[0] : `${noPages.slice(0, -1).join(", ")} and ${noPages[noPages.length - 1]}`}`;
  const tellMe = `Hi Hamza, my pages${which} didn't upload in "${test.title}". I have them here. (${displayName(student.username)})`;

  return (
    <div className="mx-auto max-w-md px-5 pb-16 pt-12">
      <div className="rise">
      {lost ? (
        <div className="text-center">
          <Icon.Warn className="mx-auto h-10 w-10 text-warning" />
          <h1 className="mt-5 text-balance text-title font-bold tracking-[-0.025em] text-ink sm:text-title-lg">{which ? `Handed in, but no page${which}` : "Handed in, but no pages arrived"}</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-2">
            {submission.autoSubmitted ? "Time ran out before they uploaded. " : ""}I can&apos;t mark what I can&apos;t see. If you wrote {which ? "it" : "your answers"} on paper, message me now.
          </p>
          <a href={waTextLink(tellMe)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "lg", fullWidth: true, className: "mt-6" })}>
            Message me on WhatsApp
          </a>
        </div>
      ) : (
      <div className="text-center">
        {/* The ring draws, then the tick, then it pulses once as it lands (pulse to confirm). */}
        <div className="pulse-confirm mx-auto flex h-20 w-20 items-center justify-center text-success" style={{ "--pulse-delay": "1150ms", "--tick-delay": "0.7s" } as React.CSSProperties}>
          <DrawnTick className="h-20 w-20" />
        </div>
        <h1 className="mt-5 text-title font-bold tracking-[-0.025em] text-ink sm:text-title-lg">Done.</h1>
        <p className="mt-2 text-base leading-relaxed text-ink-2">
          {submission.autoSubmitted ? "Time ran out, so I handed it in for you." : "Your answers are saved. Sit tight."}
        </p>
      </div>
      )}

      <Card className="mt-8 divide-y divide-hairline">
{/* After a reload the answers stay hidden until results are out: only show a real count. */}
        {submission.answers.length > 0 && (
        <Row label="Questions answered">
          <span className="font-semibold text-ink tabular-nums"><Odometer value={answered} /> of {test.questions.length}</span>
        </Row>
        )}
        {photoTest && (
        <Row label="Pages that reached me">
          <span className={pagesIn ? "font-semibold text-ink tabular-nums" : "font-semibold text-error tabular-nums"}>{pagesIn || "None"}</span>
        </Row>
        )}
        <Row label="Handed in at">
          <span className="text-right text-ink tabular-nums">{submission.submittedAt ? formatTimestamp(submission.submittedAt) : "Not yet"}</span>
        </Row>
        {/* Unknown (an older paper): leave the row out rather than say "0s". */}
        {!!submission.durationSeconds && submission.durationSeconds > 0 && (
          <Row label="Time taken">
            <span className="text-ink tabular-nums">{formatDuration(submission.durationSeconds)}</span>
          </Row>
        )}
        <Row label="Status">
          {submission.autoSubmitted ? (
            // Plain words, not an amber badge, so the gold Next below stays the only gold.
            <span className="text-right text-ink-2">Handed in when time ran out</span>
          ) : (
            <Badge tone="success">Handed in</Badge>
          )}
        </Row>
      </Card>

      {/* Nothing to mark yet: no promise of a result. */}
      {!(lost && !which) && <p className="mt-6 text-center text-base leading-relaxed text-ink-2">
        I&apos;ll mark this and release your result soon.
        {days != null && (
          <span className="mt-1 block font-semibold text-ink">
            Results usually within {days} {days === 1 ? "day" : "days"}.
          </span>
        )}
      </p>}

      {/* One gold button: telling me about the missing pages comes first. */}
      {lost ? null : next ? (
        <Link href={`/test/${next.id}`} className={buttonClasses({ size: "lg", fullWidth: true, className: "mt-6" })}>
          Next: {next.title}
        </Link>
      ) : (
        <Link href="/notes" className={buttonClasses({ size: "lg", fullWidth: true, className: "mt-6" })}>
          Revise in Notes while you wait
        </Link>
      )}
      <Link href="/dashboard" className={buttonClasses({ variant: "ghost", fullWidth: true, className: "mt-2" })}>
        Back to Home
      </Link>
      </div>
    </div>
  );
}

/**
 * How long results usually take, from this student's own last released
 * results (hand in to release). Needs at least three to say anything, so
 * the line is never a guess.
 */
function usualTurnaround(db: Database, studentId: string): number | null {
  const waits = submissionsForStudent(db, studentId)
    .filter((s) => s.status === "released" && s.submittedAt && s.releasedAt)
    .sort((a, b) => (b.releasedAt ?? "").localeCompare(a.releasedAt ?? ""))
    .slice(0, 10)
    .map((s) => +new Date(s.releasedAt!) - +new Date(s.submittedAt!))
    .filter((ms) => ms >= 0);
  if (waits.length < 3) return null;
  const avg = waits.reduce((a, b) => a + b, 0) / waits.length;
  return Math.max(1, Math.ceil(avg / 86_400_000));
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4 text-base">
      <span className="shrink-0 text-ink-2">{label}</span>
      {children}
    </div>
  );
}
