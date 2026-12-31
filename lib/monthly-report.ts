import type { Database } from "@/lib/data/seed";
import type { AttendanceDay, Student, Test } from "@/types";
import { asSeenBy, countedDays, homeworkSetFor, isAwaitingMarking, startedMs, testById, testsForStudent } from "@/lib/data/selectors";
import { isFullyGraded } from "@/lib/scoring";
import { addDays, pkDate } from "@/lib/timetable";

/**
 * The rules behind an honest monthly report: when a pause closed the portal,
 * what is known about a month, the one line at the top, and when the report
 * waits for the fee date note. Pure. Checked by scripts/check-monthly-report.mjs.
 */

const DAY = 86_400_000;
const monthOf = (iso: string | null | undefined) => {
  const ms = Date.parse(iso ?? "");
  return Number.isFinite(ms) ? pkDate(ms).slice(0, 7) : "";
};

// ---- Pauses -------------------------------------------------------------------

/**
 * One pause. `from` null: paused before the dates were kept, so the start is
 * not known. `to` null: still paused. Kept on the student's sign-in account
 * beside the pause mark (app/api/admin/access), newest last.
 */
export type PauseSpell = { from: string | null; to: string | null };

/** The mark travels with the student's sign in, so only the latest few are kept (about a year of monthly pauses). */
const KEEP = 12;
/** A pause undone, or a resume undone, within this long never happened. */
const SLIP_MS = 10 * 60_000;

const isDate = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

/** The spells read from the account; anything that isn't one is left out. */
export function readPauses(v: unknown): PauseSpell[] {
  if (!Array.isArray(v)) return [];
  const out: PauseSpell[] = [];
  for (const x of v as unknown[]) {
    if (!x || typeof x !== "object") continue;
    const { from, to } = x as Record<string, unknown>;
    if (from !== null && !isDate(from)) continue;
    if (to !== null && !isDate(to)) continue;
    if (from === null && to === null) continue;
    out.push({ from, to });
  }
  return out.slice(-KEEP);
}

/** Paused at `now`. `already`: they were paused before this press (a second press, or a new reason), so nothing starts now. */
export function startPause(saved: unknown, already: boolean, now: string): PauseSpell[] {
  const list = readPauses(saved);
  const last = list.at(-1);
  if (already || (last && last.to === null)) return list;
  if (last?.to && Date.parse(now) - Date.parse(last.to) < SLIP_MS) return [...list.slice(0, -1), { ...last, to: null }];
  return [...list, { from: now, to: null }].slice(-KEEP);
}

/** Resumed at `now`. `since`: the best known start for a pause made before dates were kept (the day they left), or null. */
export function endPause(saved: unknown, wasPaused: boolean, now: string, since: string | null = null): PauseSpell[] {
  const list = readPauses(saved);
  const last = list.at(-1);
  if (last && last.to === null) {
    const slip = !!last.from && Date.parse(now) - Date.parse(last.from) < SLIP_MS;
    return slip ? list.slice(0, -1) : [...list.slice(0, -1), { ...last, to: now }];
  }
  if (!wasPaused) return list;
  return [...list, { from: isDate(since) ? since : null, to: now }].slice(-KEEP);
}

/** What the console is told: the saved spells, plus an open one with no start for someone paused before dates were kept. */
export function pausesNow(saved: unknown, paused: boolean): PauseSpell[] {
  const list = readPauses(saved);
  return paused && list.at(-1)?.to !== null ? [...list, { from: null, to: null }] : list;
}

type SeenDb = Pick<Database, "attendanceDays" | "submissions">;

/**
 * The last moment before `end` the portal was surely open to them: the end of
 * their latest day in the register (a paused student is never put in it) or
 * their latest paper. 0 when there is none.
 */
function lastSeen(db: SeenDb, studentId: string, end: number): number {
  let best = 0;
  const endDay = pkDate(end);
  for (const a of db.attendanceDays)
    if (a.studentId === studentId && a.date < endDay) best = Math.max(best, Date.parse(`${a.date}T23:59:59+05:00`) || 0);
  for (const s of db.submissions) {
    if (s.studentId !== studentId) continue;
    const at = Date.parse(s.submittedAt ?? "");
    if (at < end) best = Math.max(best, at);
  }
  return best;
}

/**
 * Did a pause keep them from this work? Yes when it closed while they were
 * paused, or it opened during the pause and closed less than a day after they
 * were back. With no start date on the pause, only work that closed after the
 * last time they were seen counts, so an old pause never hides a real miss.
 */
export function closedByPause(db: SeenDb, studentId: string, pauses: PauseSpell[], work: { opensAt: string; closesAt: string }, nowMs: number): boolean {
  const opens = Date.parse(work.opensAt);
  const closes = Date.parse(work.closesAt);
  return pauses.some((p) => {
    const to = p.to ? Date.parse(p.to) : Infinity;
    if (!p.from) return closes <= Math.min(to, nowMs) && closes > lastSeen(db, studentId, Math.min(to, nowMs));
    const from = Date.parse(p.from);
    if (closes >= from && closes <= to) return true;
    return opens >= from && opens <= to && closes - to < DAY;
  });
}

/**
 * An absent mark from inside a pause. The first day stays: nobody paused is
 * swept into the register, so that mark came from before the pause.
 */
export function absentByPause(pauses: PauseSpell[], date: string): boolean {
  return pauses.some((p) => {
    if (!p.from) return false;
    const from = pkDate(Date.parse(p.from));
    const to = p.to ? pkDate(Date.parse(p.to)) : "9999-12-31";
    return date <= to && (date > from || (date === from && from === to));
  });
}

/** Their register for one month (yyyy-mm), oldest first, without absences from inside a pause. */
export function monthDays(db: Pick<Database, "attendanceDays" | "students">, studentId: string, month: string, pauses: PauseSpell[]): AttendanceDay[] {
  return countedDays(db, studentId)
    .filter((a) => a.date.slice(0, 7) === month && !(a.status === "absent" && absentByPause(pauses, a.date)))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---- What is known about a month --------------------------------------------------

export type MonthHomework = { set: number; handed: number; owed: string[] };

/** Handed in means submitted: an attempt still in progress is not work a parent can count. */
const handedTests = (db: Database, studentId: string) =>
  new Set(db.submissions.filter((s) => s.studentId === studentId && s.status !== "in_progress").map((s) => s.testId));

/**
 * Was this test theirs to miss? Not when a pause kept them from it, or it was
 * already open when they joined (the rule the missed test note and Today use),
 * unless Hamza reopened it for them.
 */
export function theirsToMiss(db: Database, student: Student, t: Test, pauses: PauseSpell[], nowMs: number): boolean {
  const joinedInTime = t.reopened || startedMs(db, student, t.classId, t.subjectId) <= Date.parse(t.opensAt);
  return !!joinedInTime && !closedByPause(db, student.id, pauses, t, nowMs);
}

/** Tests of theirs that closed in the month, without the ones that were never theirs to miss. */
export function monthTests(db: Database, student: Student, month: string, pauses: PauseSpell[], nowMs: number): Test[] {
  const handed = handedTests(db, student.id);
  return testsForStudent(db, student).filter((t) => monthOf(t.closesAt) === month && (handed.has(t.id) || theirsToMiss(db, student, t, pauses, nowMs)));
}

/** Homework of theirs that fell due in the month and is past its deadline. Null when there was none. */
export function monthHomework(db: Database, student: Student, month: string, pauses: PauseSpell[], nowMs: number): MonthHomework | null {
  const handed = new Set(db.assignmentSubmissions.filter((x) => x.studentId === student.id).map((x) => x.assignmentId));
  const due = db.assignments.filter(
    (a) =>
      monthOf(a.dueAt) === month &&
      Date.parse(a.dueAt) <= nowMs &&
      homeworkSetFor(db, student, a) &&
      (handed.has(a.id) || !closedByPause(db, student.id, pauses, { opensAt: a.createdAt, closesAt: a.dueAt }, nowMs)),
  );
  if (!due.length) return null;
  const owed = due.filter((a) => !handed.has(a.id)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  return { set: due.length, handed: due.length - owed.length, owed: owed.map((a) => a.title) };
}

/** Whether a month has anything true to report, and whether any of it is a marked test. */
export function monthKnown(db: Database, student: Student, month: string, pauses: PauseSpell[], nowMs: number): { any: boolean; marked: boolean } {
  // A paper whose test was deleted has no marks the report can show.
  const marked = db.submissions.some((s) => s.studentId === student.id && s.status === "released" && monthOf(s.submittedAt) === month && db.tests.some((t) => t.id === s.testId));
  const any =
    marked ||
    db.attendanceMonths.some((a) => a.studentId === student.id && a.month.slice(0, 7) === month) ||
    monthDays(db, student.id, month, pauses).length > 0 ||
    monthTests(db, student, month, pauses, nowMs).length > 0 ||
    monthHomework(db, student, month, pauses, nowMs) !== null;
  return { any, marked };
}

// ---- The line at the top --------------------------------------------------------

export type HeadlineInput = {
  average: number | null;
  /** Points up or down on last month, or null. */
  change: number | null;
  /** Classes in the register, or null when there is none. `percent` is what the report prints. */
  classes: { came: number; missed: number; percent: number } | null;
  tests: { set: number; missed: number };
  homework: MonthHomework | null;
  /** They joined during this month. */
  isNew: boolean;
};

/**
 * One kind, true line. Classes and tests missed are looked at first, so good
 * marks never hide a month mostly spent away. One missed class is nothing to
 * remark on. Only ever about this child.
 */
export function reportHeadline({ average, change, classes, tests, homework, isNew }: HeadlineInput): string {
  const total = classes ? classes.came + classes.missed : 0;
  const came = !classes ? null : total ? (classes.came / total) * 100 : classes.percent;
  const several = !classes || !total || classes.missed >= 2;
  const mostlyAway = came !== null && several && came < 60;
  const someAway = came !== null && several && came < 80;
  const testsMissed = tests.missed > 0 && tests.missed * 2 >= tests.set;
  const goodMarks = average !== null && average >= 65;
  const improving = change !== null && change >= 5;

  if (mostlyAway && testsMissed) return "Classes and tests to catch up on";
  if (mostlyAway) return goodMarks ? "Good marks, classes to catch up on" : "Classes to catch up on";
  if (testsMissed) return goodMarks ? "Good marks, tests to catch up on" : "Tests to catch up on";
  if (someAway) return improving ? "Improving, a few classes missed" : goodMarks ? "Good marks, a few classes missed" : "A few classes missed";
  if (average === null) {
    if (isNew) return "A fresh start";
    const allIn = !!homework && homework.handed === homework.set;
    const inClass = came !== null && came >= 80;
    if (inClass) return allIn ? "In class, homework all handed in" : "Good attendance";
    if (homework) return allIn ? "Homework all handed in" : "Homework to catch up on";
    // Mostly read after the month is over, so never "so far".
    return "The month in short";
  }
  if (improving) return "Improving";
  if (average >= 80) return "A strong month";
  if (average >= 65) return "Steady progress";
  return average >= 50 ? "Getting there" : "Needs support";
}

// ---- Waiting for papers to be checked ------------------------------------------------

/**
 * A test that keeps a report back. `mark`: a paper to check. `release`: every
 * mark is in, the result has not gone out (the report only shows results that
 * have). `open`: nothing to do yet, the test is still running.
 */
export type WaitingTest = { test: Test; submissionId: string | null; state: "mark" | "release" | "open" };

/**
 * What still has to be checked before this student's report for `month` can go
 * (Hamza, 2026-12-31: no report before every test of the month is checked).
 * A paper belongs to the month it was handed in or the month its test closed,
 * the two ways the report counts one. On the last day of the month a test of
 * theirs that is still running counts too. A paper on a test that runs past
 * the last day reports are offered is left out, or the report could never go.
 */
export function waitingTests(db: Database, student: Student, month: string, pauses: PauseSpell[], nowMs: number): WaitingTest[] {
  const lastDay = `${addDays(`${month}-28`, 7).slice(0, 7)}-${String(REPORT_UNTIL_DAY).padStart(2, "0")}`;
  const out: WaitingTest[] = [];
  for (const sub of db.submissions) {
    if (sub.studentId !== student.id || !isAwaitingMarking(db, sub)) continue;
    const test = asSeenBy(db, testById(db, sub.testId)!, student.id);
    if (monthOf(sub.submittedAt) !== month && monthOf(test.closesAt) !== month) continue;
    const closes = Date.parse(test.closesAt);
    const running = closes > nowMs;
    if (running && pkDate(closes) > lastDay) continue;
    out.push({ test, submissionId: sub.id, state: !isFullyGraded(test, sub) ? "mark" : running ? "open" : "release" });
  }
  const today = pkDate(nowMs);
  if (today.slice(0, 7) === month && addDays(today, 1).slice(0, 7) !== month) {
    const handed = handedTests(db, student.id);
    for (const test of monthTests(db, student, month, pauses, nowMs))
      if (test.status === "active" && !handed.has(test.id) && Date.parse(test.opensAt) <= nowMs && Date.parse(test.closesAt) > nowMs) out.push({ test, submissionId: null, state: "open" });
  }
  return out.sort((a, b) => a.test.closesAt.localeCompare(b.test.closesAt));
}

// ---- Waiting for the fee date note --------------------------------------------------

/** The mark the fee date note leaves in the sent log (FEE_NOTE in lib/student-facts.ts, which only runs in the browser). */
const FEE_NOTE_KIND = "fee_note";
/** With the note out, the report comes from this day of the month. */
export const HELD_UNTIL_DAY = 6;
/** However late the note went, the report is offered from this day, so there are days left to send it. */
const HELD_AT_MOST_DAY = 12;

/** A month's report can be sent until this day of the next month, then it closes itself. */
export const REPORT_UNTIL_DAY = 14;

/**
 * The month a report sent today is about, and the last day it is offered.
 * Report day is the last day of the month (Hamza, 2026-12-31), so that day
 * already means this month; until the 14th after it, still that month. `open`
 * is false for the rest of the month, when no report is due.
 */
export function reportingMonth(today: string): { month: string; until: string; open: boolean } {
  const day = Number(today.slice(8, 10));
  const untilIn = (m: string) => `${m}-${String(REPORT_UNTIL_DAY).padStart(2, "0")}`;
  const tomorrow = addDays(today, 1);
  if (tomorrow.slice(0, 7) !== today.slice(0, 7)) return { month: today.slice(0, 7), until: untilIn(tomorrow.slice(0, 7)), open: true };
  if (day <= REPORT_UNTIL_DAY) return { month: addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7), until: untilIn(today.slice(0, 7)), open: true };
  return { month: today.slice(0, 7), until: untilIn(addDays(`${today.slice(0, 7)}-28`, 7).slice(0, 7)), open: false };
}

/**
 * The first day (YYYY-MM-DD) this month's report may be offered to this parent:
 * the last day of the month, or the 6th after it when the fee date note reached
 * them in the week before (later still when the note went out in the new month
 * itself, so there is always about a week between the two).
 */
export function reportFrom(sent: Database["remindersSent"], studentId: string, today: string): string {
  const first = `${reportingMonth(today).until.slice(0, 7)}-01`;
  const onDay = (n: number) => addDays(first, n - 1);
  let from = addDays(first, -1);
  for (const r of sent) {
    if (r.studentId !== studentId || r.kind !== FEE_NOTE_KIND) continue;
    const at = Date.parse(r.sentAt);
    if (!Number.isFinite(at)) continue;
    const weekOn = addDays(pkDate(at), 7);
    if (weekOn <= first) continue;
    const day = [onDay(HELD_UNTIL_DAY), weekOn].sort().at(-1)!;
    const capped = day > onDay(HELD_AT_MOST_DAY) ? onDay(HELD_AT_MOST_DAY) : day;
    if (capped > from) from = capped;
  }
  return from;
}
