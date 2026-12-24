/**
 * Pure selectors over the database snapshot, for display. Access itself is
 * enforced by row-level security in supabase/migrations.
 */
import type { Activity, Announcement, AttendanceDay, AttendanceStatus, Student, Submission, Test, TestExtension, TestStats, TestStatus } from "@/types";
import type { Database } from "@/lib/data/seed";
import { awardedMarks, percent, totalMarks } from "@/lib/scoring";
import { takesLevelSubject } from "@/lib/levels";
import { isTestAccount } from "@/lib/display-name";

export const cohortById = (db: Database, id: string | null) =>
  id ? db.cohorts.find((c) => c.id === id) ?? null : null;
export const studentById = (db: Database, id: string) => db.students.find((s) => s.id === id) ?? null;
export const testById = (db: Database, id: string) => db.tests.find((t) => t.id === id) ?? null;

// ---- Archive ---------------------------------------------------------------
// Switching a cohort off moves everything that belongs to it into the archive:
// its students, its tests, and the work handed in for them. Nothing is deleted,
// and switching the cohort back on brings it all back.

/** Ids of the cohorts that are switched off. */
export function archivedCohortIds(db: Database): Set<string> {
  return new Set(db.cohorts.filter((c) => !c.active).map((c) => c.id));
}
/** A test for one switched-off cohort. Tests for everyone are never archived. */
export function isArchivedTest(db: Database, t: Test, off = archivedCohortIds(db)): boolean {
  return !!t.cohortId && off.has(t.cohortId);
}
/** A student whose cohort is switched off (a past student). */
export function isArchivedStudent(db: Database, s: Student, off = archivedCohortIds(db)): boolean {
  return off.has(s.cohortId);
}
/** Work handed in for an archived test, or by a past student. */
export function isArchivedSubmission(db: Database, sub: Submission, off = archivedCohortIds(db)): boolean {
  const t = testById(db, sub.testId);
  const st = studentById(db, sub.studentId);
  return (!!t && isArchivedTest(db, t, off)) || (!!st && isArchivedStudent(db, st, off));
}
/**
 * A paper waiting for Hamza's marks: handed in and not released, its test and
 * student still on the portal, not archived, and not the test account. Today's
 * "To mark" and the Submissions page both count with this one rule.
 */
export function isAwaitingMarking(db: Database, sub: Submission, off = archivedCohortIds(db)): boolean {
  if (sub.status !== "submitted") return false;
  const st = studentById(db, sub.studentId);
  return !!st && !!testById(db, sub.testId) && !isTestAccount(st) && !isArchivedSubmission(db, sub, off);
}
export const submissionById = (db: Database, id: string) =>
  db.submissions.find((s) => s.id === id) ?? null;

export const studentsInCohort = (db: Database, cohortId: string) =>
  db.students.filter((s) => s.cohortId === cohortId);

/**
 * The status to show for a test. A test that is still marked active once its
 * close time has passed reads as closed — the window, not a manual edit, is
 * what actually stops students submitting (see `testWindow`), so the badge
 * follows the clock. Draft and a manual close are left alone.
 */
export function liveStatus(test: Test, nowMs = Date.now()): TestStatus {
  if (test.status === "active" && nowMs >= new Date(test.closesAt).getTime()) return "closed";
  return test.status;
}

/** Whether a test is scoped to this student: cohort + class + subject match. */
export const testCoversStudent = (test: Test, student: Student) =>
  (test.cohortId === null || test.cohortId === student.cohortId) &&
  takesLevelSubject(student, test.classId, test.subjectId);

/** Students the test is assigned to — the denominator for completion (not those who joined, or started its subject or level, after it closed). */
export const eligibleStudents = (db: Database, test: Test) =>
  db.students.filter(
    (s) =>
      testCoversStudent(test, s) &&
      (+new Date(test.closesAt) > startedMs(db, s, test.classId, test.subjectId) || db.submissions.some((x) => x.testId === test.id && x.studentId === s.id)),
  );

/**
 * When a student's account was made. Their portal starts here: anything that
 * was already over before they joined (closed tests, past deadlines, old
 * notices and notifications) belongs to someone else's history, not theirs.
 */
export const joinedMs = (s: Pick<Student, "createdAt">) => +new Date(s.createdAt) || 0;

// When each student last started a level or subject they were added to after joining, by "student|class:id" / "student|subject:id".
const startsMemo = new WeakMap<Activity[], Map<string, number>>();
function startsOf(activities: Activity[]): Map<string, number> {
  let m = startsMemo.get(activities);
  if (m) return m;
  m = new Map();
  for (const a of activities) {
    if (!a.studentId) continue;
    const key =
      a.type === "student_subject_joined" && a.subjectId
        ? `${a.studentId}|subject:${a.subjectId}`
        : a.type === "student_subject_joined" && a.cohortId
          ? `${a.studentId}|cohort:${a.cohortId}`
          : a.type === "student_joined_class" && a.classId
            ? `${a.studentId}|class:${a.classId}`
            : "";
    const at = +new Date(a.createdAt);
    if (key && at > (m.get(key) ?? 0)) m.set(key, at);
  }
  startsMemo.set(activities, m);
  return m;
}
/**
 * When this student's work in a level and subject starts: the day they joined,
 * or later, the moment Hamza added that level or subject to them. A test or
 * homework that was over before then was never theirs.
 */
export function startedMs(db: Pick<Database, "activities">, s: Pick<Student, "id" | "createdAt" | "cohortId">, classId: string | null | undefined, subjectId: string | null | undefined): number {
  const m = startsOf(db.activities);
  return Math.max(
    joinedMs(s),
    m.get(`${s.id}|cohort:${s.cohortId}`) ?? 0,
    classId ? (m.get(`${s.id}|class:${classId}`) ?? 0) : 0,
    subjectId ? (m.get(`${s.id}|subject:${subjectId}`) ?? 0) : 0,
  );
}
/** Notices from the few days before joining still count (a welcome note, the session plan). */
const NOTICE_GRACE_MS = 3 * 86_400_000;

/** "/test/<id>#until=<ISO>" -> the ISO, or null. */
const untilOf = (link: string | undefined) => {
  const m = link?.match(/#until=([^&]+)$/);
  return m && !Number.isNaN(+new Date(decodeURIComponent(m[1]))) ? decodeURIComponent(m[1]) : null;
};

/**
 * Every late window, newest first. Each is a "test_reopened" notification
 * addressed to the student, with the end time carried in its link.
 */
export function lateWindows(db: Database): TestExtension[] {
  const out: TestExtension[] = [];
  const seen = new Set<string>();
  const rows = db.activities
    .filter((a) => a.type === "test_reopened" && a.testId && a.studentId)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  for (const a of rows) {
    const key = `${a.testId}|${a.studentId}`;
    const until = untilOf(a.link);
    if (!until || seen.has(key)) continue; // only the newest window counts
    seen.add(key);
    out.push({ testId: a.testId!, studentId: a.studentId!, until, createdAt: a.createdAt });
  }
  return out;
}

/** The late window Hamza opened for this student on this test, if any. */
export function extensionFor(db: Database, testId: string, studentId: string): TestExtension | null {
  return lateWindows(db).find((e) => e.testId === testId && e.studentId === studentId) ?? null;
}

/**
 * Handed in during a late window Hamza opened. The database still flags these
 * "late" (it only knows the normal close time), so screens say so kindly.
 */
export function inLateWindow(db: Database, sub: Submission): boolean {
  const ext = extensionFor(db, sub.testId, sub.studentId);
  return !!ext && !!sub.submittedAt && +new Date(sub.submittedAt) <= +new Date(ext.until) + 2 * 60_000;
}

/**
 * The test as this student sees it: if Hamza reopened it just for them, it
 * closes at their own later time (and is marked `reopened`). Everyone else's
 * copy is unchanged.
 */
export function asSeenBy(db: Database, test: Test, studentId: string | null | undefined): Test {
  if (!studentId || test.status === "draft") return test;
  const ext = extensionFor(db, test.id, studentId);
  if (!ext || +new Date(ext.until) <= +new Date(test.closesAt)) return test;
  return { ...test, closesAt: ext.until, status: test.status === "closed" ? "active" : test.status, reopened: true };
}

/** One test by id, with this student's own late window applied. */
export const testForStudent = (db: Database, id: string, studentId: string | null | undefined) => {
  const t = testById(db, id);
  return t ? asSeenBy(db, t, studentId) : null;
};

/** Tests a student can see: cohort + class + subject match, never drafts, nothing that closed before they joined (unless they sat it). Late windows applied. */
export function testsForStudent(db: Database, student: Student): Test[] {
  return db.tests
    .filter((t) => t.status !== "draft" && testCoversStudent(t, student))
    .map((t) => asSeenBy(db, t, student.id))
    .filter((t) => +new Date(t.closesAt) > startedMs(db, student, t.classId, t.subjectId) || db.submissions.some((s) => s.testId === t.id && s.studentId === student.id));
}

/** Announcements visible to a student (cohort-scoped), from shortly before they joined onwards. */
export function announcementsForStudent(db: Database, student: Student): Announcement[] {
  const since = joinedMs(student) - NOTICE_GRACE_MS;
  return db.announcements.filter(
    (a) => (a.cohortId === null || a.cohortId === student.cohortId) && +new Date(a.createdAt) >= since,
  );
}

/**
 * Who a new notice reaches: its cohort's students (or everyone when it has no
 * cohort), only while their cohort is switched on, never the test account.
 * The same rule the server uses to send it to phones (notifyAnnouncement).
 */
export function announcementAudience(db: Database, cohortId: string | null): Student[] {
  const off = archivedCohortIds(db);
  return db.students.filter((s) => (!cohortId || s.cohortId === cohortId) && !(s.cohortId && off.has(s.cohortId)) && !isTestAccount(s));
}

/**
 * Was this homework set for this student? Its cohort, its level and subject when
 * set (the subjects they take at that level, so A2 Business with AS Accounting
 * never brings A2 Accounting), and not due before they started there. The rule the Homework page's
 * hand-in list and lib/attention.ts use, as one pure helper for other pages.
 */
export function homeworkSetFor(
  db: Pick<Database, "activities">,
  s: Pick<Student, "id" | "createdAt" | "cohortId" | "classIds" | "subjectIds" | "levelSubjects">,
  a: { cohortId: string | null; classId?: string | null; subjectId?: string | null; dueAt: string },
): boolean {
  return (
    a.cohortId === s.cohortId &&
    startedMs(db, s, a.classId, a.subjectId) < +new Date(a.dueAt) &&
    takesLevelSubject(s, a.classId ?? null, a.subjectId ?? null)
  );
}

/** Work a student is set: only the subjects they take at that level, and nothing whose deadline had passed before they joined (unless they handed it in). */
export function assignmentsForStudent(db: Database, student: Student) {
  const since = joinedMs(student);
  return db.assignments.filter(
    (a) => (+new Date(a.dueAt) > since && takesLevelSubject(student, a.classId, a.subjectId)) || db.assignmentSubmissions.some((s) => s.assignmentId === a.id && s.studentId === student.id),
  );
}

export function submissionFor(db: Database, studentId: string, testId: string): Submission | null {
  return (
    db.submissions.find((s) => s.studentId === studentId && s.testId === testId) ?? null
  );
}

export function submissionsForTest(db: Database, testId: string): Submission[] {
  return db.submissions.filter((s) => s.testId === testId);
}

export function submissionsForStudent(db: Database, studentId: string): Submission[] {
  return db.submissions.filter((s) => s.studentId === studentId);
}

/** Per-test admin stats: submissions, average %, completion %. */
export function testStats(db: Database, test: Test): TestStats {
  // Hamza's own test account never counts towards a test's figures.
  const practice = new Set(db.students.filter(isTestAccount).map((s) => s.id));
  // Handed in only: a student who opened the test and walked away has not completed it.
  const subs = submissionsForTest(db, test.id).filter((s) => !practice.has(s.studentId) && s.status !== "in_progress");
  const eligible = eligibleStudents(db, test).filter((s) => !practice.has(s.id)).length;
  const total = totalMarks(test);
  // Average only what has actually been marked. Counting a script that is still
  // waiting on the teacher as 0 dragged every average down to nonsense.
  const graded = subs.filter((s) => s.status === "released");
  const averagePercent =
    graded.length > 0 && total > 0
      ? Math.round(
          (graded.reduce((sum, s) => sum + percent(awardedMarks(s), total), 0) / graded.length) * 10,
        ) / 10
      : null;
  return {
    submissionCount: subs.length,
    pendingCount: subs.filter((s) => s.status === "submitted").length,
    averagePercent,
    completionPercent: eligible > 0 ? Math.round((subs.length / eligible) * 100) : 0,
  };
}

// ---- Attendance ------------------------------------------------------------
//
// A student's register starts on the day they joined (their account was made,
// see `joinedMs`). A mark dated before that day can only be a mistake (a bulk
// "mark the rest absent" on an old date, or an old automatic sweep), so it is
// never counted, even while the row still sits in the database. On the joining
// day itself, present and late count but absent does not: the class may well
// have been over before they were added.

/** Pakistan calendar date (YYYY-MM-DD) of a moment. Classes run on Pakistan dates. */
// One formatter, made once (see pkDate in lib/timetable.ts): this runs for every register row.
const PK_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" });
export const pkDay = (ms: number) => PK_YMD.format(new Date(ms));

/** The Pakistan date a student joined, or "" when unknown (then everything counts). */
export const joinedDate = (s: Pick<Student, "createdAt">) => {
  const ms = +new Date(s.createdAt);
  return ms ? pkDay(ms) : "";
};

/** Does an attendance mark on this date count for this student? Unknown student or date: yes. */
export function countsFor(s: Pick<Student, "createdAt"> | null | undefined, date: string, status?: AttendanceStatus): boolean {
  if (!s) return true;
  const j = joinedDate(s);
  if (!j || date > j) return true;
  if (date < j) return false;
  return status !== "absent";
}

/**
 * May a bulk sweep (automatic or "Mark the rest") give this student a mark for
 * this date? Never before they joined. On the joining day only when one of the
 * day's classes started after they were added (`startsMs`); with no class times
 * known, not at all. A mark tapped by hand is always allowed.
 */
export function canBeSwept(s: Pick<Student, "createdAt">, date: string, startsMs: number[] = []): boolean {
  const j = joinedDate(s);
  if (!j || date > j) return true;
  if (date < j) return false;
  const since = joinedMs(s);
  return startsMs.some((t) => t >= since);
}

type AttendanceDb = Pick<Database, "attendanceDays" | "attendanceMonths"> & { students?: Database["students"] };

/** A student's register rows that count (see above), any order. */
export function countedDays(db: Pick<AttendanceDb, "attendanceDays" | "students">, studentId: string): AttendanceDay[] {
  const s = db.students?.find((x) => x.id === studentId);
  return db.attendanceDays.filter((a) => a.studentId === studentId && countsFor(s, a.date, a.status));
}

/**
 * A student's attendance for a month, as a percentage.
 *
 * A typed monthly figure always wins — it is the teacher's own number, entered
 * or corrected by hand. Otherwise it is derived from the daily register (only
 * days from joining on), where a late counts as half a day present.
 */
export function attendancePercent(db: AttendanceDb, studentId: string, month: string): number | null {
  const typed = db.attendanceMonths.find((a) => a.studentId === studentId && a.month === month);
  if (typed) return typed.percent;

  const days = countedDays(db, studentId).filter((a) => a.date.slice(0, 7) === month.slice(0, 7));
  if (!days.length) return null;
  const score = days.reduce((n, d) => n + (d.status === "present" ? 1 : d.status === "late" ? 0.5 : 0), 0);
  return Math.round((score / days.length) * 1000) / 10;
}

/** Consecutive absences ending at the most recent counted day. */
export function absenceStreak(db: Pick<AttendanceDb, "attendanceDays" | "students">, studentId: string): number {
  const days = countedDays(db, studentId).sort((a, b) => b.date.localeCompare(a.date));
  let n = 0;
  for (const d of days) {
    if (d.status !== "absent") break;
    n++;
  }
  return n;
}
