import type { Database } from "@/lib/data/seed";
import type { Submission } from "@/types";
import { archivedCohortIds, extensionFor, isAwaitingMarking, studentById, submissionFor, testById } from "@/lib/data/selectors";
import { displayName, isTestAccount } from "@/lib/display-name";
import { isReopenAsk } from "@/lib/reopen-ask";
import type { StaffArea } from "@/lib/staff-areas";

/**
 * What the teacher bell rings for (Hamza, 25 Dec 2026: only when needed).
 * Worked out from what is waiting now, not from a list of messages: a line
 * goes when the thing is done, with nothing to mark as read. Who opened
 * which note is on the Activity page.
 */
export interface Need {
  key: string;
  title: string;
  meta: string;
  href: string;
  /** When it began waiting, ms. */
  at: number;
}

const DAY = 86_400_000;
/** An ask for a missed test, or a paper with no pages, is old news after this. */
const FRESH_DAYS = 14;

/** A paper whose questions are photos, handed in without a single page. */
function noPages(db: Database, sub: Submission): boolean {
  const test = testById(db, sub.testId);
  const photos = test?.questions.filter((q) => q.type === "photo") ?? [];
  // No answers read at all is "not known", never "nothing arrived".
  if (!photos.length || !sub.answers.length) return false;
  return photos.every((q) => {
    const a = sub.answers.find((x) => x.questionId === q.id);
    return !(a?.photoUrls?.length || a?.photoDataUrl);
  });
}

/** `staff`: the parts switched on for an assistant; null for Hamza, who sees all of it. */
export function teacherNeeds(db: Database, nowMs: number, staff: StaffArea[] | null): Need[] {
  const may = (part: StaffArea) => !staff || staff.includes(part);
  const off = archivedCohortIds(db);
  const nameOf = (id: string) => {
    const s = studentById(db, id);
    return s ? displayName(s.username) || s.username : "A student";
  };
  const out: Need[] = [];

  if (may("marking")) {
    const waiting = new Map<string, Submission[]>();
    for (const s of db.submissions) {
      if (!isAwaitingMarking(db, s, off)) continue;
      const at = +new Date(s.submittedAt ?? 0);
      if (nowMs - at < FRESH_DAYS * DAY && noPages(db, s))
        out.push({ key: `pages-${s.id}`, title: `No pages from ${nameOf(s.studentId)}`, meta: `${testById(db, s.testId)?.title ?? "A test"} was handed in without its photos`, href: `/admin/grading/${s.id}`, at });
      else waiting.set(s.testId, [...(waiting.get(s.testId) ?? []), s]);
    }
    for (const [testId, subs] of waiting)
      out.push({
        key: `mark-${testId}`,
        title: `${subs.length === 1 ? "1 paper" : `${subs.length} papers`} to mark`,
        meta: testById(db, testId)?.title ?? "A test",
        href: subs.length === 1 ? `/admin/grading/${subs[0].id}` : "/admin/submissions",
        at: Math.max(...subs.map((s) => +new Date(s.submittedAt ?? 0))),
      });
  }

  if (may("homework")) {
    const current = new Set(db.students.filter((s) => !off.has(s.cohortId) && !isTestAccount(s)).map((s) => s.id));
    const waiting = new Map<string, number[]>();
    for (const x of db.assignmentSubmissions) if (!x.feedback && current.has(x.studentId)) waiting.set(x.assignmentId, [...(waiting.get(x.assignmentId) ?? []), +new Date(x.submittedAt)]);
    for (const [id, times] of waiting) {
      const a = db.assignments.find((x) => x.id === id);
      if (a) out.push({ key: `reply-${id}`, title: `${times.length === 1 ? "1 homework" : `${times.length} homeworks`} to reply to`, meta: a.title, href: `/admin/assignments?open=${id}`, at: Math.max(...times) });
    }
  }

  // Opening a test again is Hamza's alone.
  if (!staff) {
    const seen = new Set<string>();
    for (const a of db.activities) {
      if (!isReopenAsk(a) || !a.testId || !a.studentId) continue;
      const at = +new Date(a.createdAt);
      const id = `${a.studentId}|${a.testId}`;
      const test = testById(db, a.testId);
      if (seen.has(id) || nowMs - at > FRESH_DAYS * DAY || !test || !studentById(db, a.studentId)) continue;
      seen.add(id);
      // Opened again since, or sat: dealt with.
      const ext = extensionFor(db, a.testId, a.studentId);
      if ((ext && +new Date(ext.until) > at) || submissionFor(db, a.studentId, a.testId)) continue;
      out.push({ key: `ask-${id}`, title: `${nameOf(a.studentId)} asked for a test again`, meta: test.title, href: `/admin/tests/${test.id}`, at });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
