import type { Database } from "@/lib/data/seed";
import type { Activity } from "@/types";
import { submissionFor, testForStudent } from "@/lib/data/selectors";
import { gradeSubmission } from "@/lib/grading";
import { categoryOf, testNotificationStatus } from "@/lib/notifications";
import { formatWhen } from "@/lib/time";

export interface Earlier {
  a: Activity;
  title: string;
  line?: string;
  done: boolean;
}

/** What an alert comes to now: the mark for a result, "Handed in" for a test. Null when it is on the to do list instead. */
function settle(db: Database, a: Activity, studentId: string, nowMs: number): Earlier | null {
  const kind = categoryOf(a.type);
  const test = a.testId ? testForStudent(db, a.testId, studentId) : null;
  if (test && (kind === "tests" || kind === "results") && a.type !== "test_deleted") {
    const sub = submissionFor(db, studentId, test.id);
    if (sub?.status === "released") {
      const g = gradeSubmission(test, sub);
      return { a, title: test.title, line: `${g.awarded} out of ${g.total}`, done: true };
    }
    if (sub && sub.status !== "in_progress") return { a, title: test.title, line: "Handed in", done: true };
    const status = testNotificationStatus(test.opensAt, test.closesAt, nowMs);
    if (status === "active" || status === "closing_soon") return null;
    return { a, title: test.title, line: status === "upcoming" ? `Opens ${formatWhen(test.opensAt)}` : "Closed", done: false };
  }
  return { a, title: a.title, line: a.description, done: false };
}

/** The newest word on each test only: "new test", "test changed" and "result out" are one story. */
export function earlierOf(db: Database, activities: Activity[], studentId: string, nowMs: number): Earlier[] {
  const seen = new Set<string>();
  return activities.flatMap((a) => {
    if (a.testId) {
      if (seen.has(a.testId)) return [];
      seen.add(a.testId);
    }
    const e = settle(db, a, studentId, nowMs);
    return e ? [e] : [];
  });
}
