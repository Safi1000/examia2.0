/**
 * Everything a parent's monthly report says, worked out in one place.
 * Pure: reads the database snapshot, returns plain data. The PDF
 * (components/admin/ReportDocument.tsx) only lays it out.
 *
 * Rules that keep it honest:
 *  - "This month" = tests that closed in the month (set work) and results
 *    handed in during the month (marked work).
 *  - Results are listed in the order they were sat, with real marks.
 *  - No class averages or comparisons with other students (Hamza, 2026-12-01):
 *    the report is about this child only.
 *  - Anything with no data (attendance, last month) is left out, never "—".
 */
import type { Database } from "@/lib/data/seed";
import type { Test } from "@/types";
import {
  attendancePercent,
  countedDays,
  cohortById,
  studentById,
  submissionsForStudent,
  testById,
  testsForStudent,
} from "@/lib/data/selectors";
import { capAs, gradeLetter, gradeSubmission, isAsStudent, type GradeLetter } from "@/lib/grading";
import { topicMastery } from "@/lib/scoring";
import { displayName } from "@/lib/display-name";
import { syllabusProgress } from "@/lib/syllabus-progress";
import { LEVEL_SHORT } from "@/lib/notes-library";

export interface ReportResult {
  title: string;
  subject: string;
  /** yyyy-mm-dd the work was handed in. */
  date: string;
  awarded: number;
  total: number;
  percent: number;
}

export interface ReportTopic {
  name: string;
  subject: string;
  percent: number;
  awarded: number;
  available: number;
}

export interface ReportData {
  name: string;
  firstName: string;
  cohort: string | null;
  subjects: string[];
  /** yyyy-mm. */
  month: string;
  monthLabel: string;
  summary: string;
  average: number | null;
  /** Rough Cambridge-style grade from the average, labelled "indicative" on the page. */
  grade: GradeLetter | null;
  prevAverage: number | null;
  change: number | null;
  set: number;
  handedIn: number;
  awaiting: number;
  /** Null when nothing was recorded this month. `days` is the register, oldest first; `last` is last month's figure. */
  attendance: { percent: number; present: number; late: number; absent: number; days: Array<{ date: string; status: "present" | "late" | "absent" }>; last: number | null } | null;
  results: ReportResult[];
  strengths: ReportTopic[];
  focus: ReportTopic[];
  /** One line per subject: how many tests, the average, a plain verdict. */
  bySubject: Array<{ subject: string; tests: number; average: number; grade: GradeLetter; verdict: string }>;
  /** Tests still open, soonest first: what is coming up. */
  upcoming: Array<{ title: string; closes: string }>;
  missed: Array<{ title: string; closed: string }>;
  /** Every test set this month, in closing order: handed in, missed, or still open. */
  dots: Array<"done" | "missed" | "open">;
  /** A short handwritten headline for the month. */
  headline: string;
  nextSteps: string[];
  teacherNote: string;
  /** AS-only student: the grade scale tops out at A. */
  asOnly: boolean;
  /** How far through the syllabus each subject is, from the notes released by the end of the month. */
  syllabus: Array<{ label: string; covered: number; total: number; added: number; latest: string | null }>;
}

// Months and days are Pakistan's: a test handed in at 2 am on the 1st belongs to that month, not the last.
const PK_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" });
const dayOf = (iso: string | null | undefined) => {
  if (!iso) return "";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso.slice(0, 10) : PK_DAY.format(ms);
};
const monthOf = (iso: string | null | undefined) => dayOf(iso).slice(0, 7);
const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function reportData(db: Database, studentId: string, month: string, teacherNote = ""): ReportData | null {
  const student = studentById(db, studentId);
  if (!student) return null;
  if (!month) month = monthOf(new Date().toISOString());
  const name = displayName(student.username);
  const firstName = name.split(" ")[0];

  const mine = submissionsForStudent(db, student.id);
  const released = mine.filter((s) => s.status === "released");

  const resultFor = (sub: (typeof released)[number]): ReportResult | null => {
    const t = testById(db, sub.testId);
    if (!t) return null;
    const g = gradeSubmission(t, sub);
    return {
      title: t.title,
      subject: t.subject,
      date: dayOf(sub.submittedAt),
      awarded: g.awarded,
      total: g.total,
      percent: round1(g.percent),
    };
  };

  const inMonth = (m: string) =>
    released
      .filter((s) => monthOf(s.submittedAt) === m)
      .map(resultFor)
      .filter((r): r is ReportResult => !!r)
      .sort((a, b) => a.date.localeCompare(b.date));

  const results = inMonth(month);
  const prev = inMonth(shiftMonth(month, -1));

  const average = mean(results.map((r) => r.percent));
  const prevAverage = mean(prev.map((r) => r.percent));
  const change = average != null && prevAverage != null ? round1(average - prevAverage) : null;

  // Work set this month: tests for this student that closed in the month.
  const setTests: Test[] = testsForStudent(db, student).filter((t) => monthOf(t.closesAt) === month);
  // Handed in means submitted: an attempt still in progress is not work a parent can count.
  const handed = new Set(mine.filter((s) => s.status !== "in_progress").map((s) => s.testId));
  const handedIn = setTests.filter((t) => handed.has(t.id)).length;
  const awaiting = mine.filter((s) => s.status === "submitted" && monthOf(s.submittedAt) === month).length;
  const missed = setTests
    .filter((t) => !handed.has(t.id) && new Date(t.closesAt).getTime() < Date.now())
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt))
    .map((t) => ({ title: t.title, closed: dayOf(t.closesAt) }));

  // Attendance from the register (or a typed monthly figure).
  const typed = db.attendanceMonths.find((a) => a.studentId === student.id && a.month.slice(0, 7) === month);
  // Only days from joining on (see countsFor in lib/data/selectors.ts).
  const days = countedDays(db, student.id).filter((a) => a.date.slice(0, 7) === month);
  const present = days.filter((d) => d.status === "present").length;
  const late = days.filter((d) => d.status === "late").length;
  const absent = days.filter((d) => d.status === "absent").length;
  // A figure Hamza typed wins (as on the Attendance page); the day counts still show.
  const register = days.toSorted((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, status: d.status }));
  const [ly, lm] = month.split("-").map(Number);
  const lastMonth = new Date(Date.UTC(ly, lm - 2, 1)).toISOString().slice(0, 7);
  const last = attendancePercent(db, student.id, `${lastMonth}-01`);
  const attendance = typed
    ? { percent: typed.percent, present, late, absent, days: register, last }
    : days.length
      ? { percent: round1(((present + late * 0.5) / days.length) * 100), present, late, absent, days: register, last }
      : null;

  // Topics from this month's marked work.
  const monthSubs = released.filter((s) => monthOf(s.submittedAt) === month);
  const tests = monthSubs.map((s) => testById(db, s.testId)).filter((t): t is Test => !!t);
  const mastery = topicMastery(tests, monthSubs).filter((m) => m.available > 0);
  const strengths = mastery
    .filter((m) => m.percent >= 70)
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 3)
    .map((m) => ({ name: m.name, subject: m.subject, percent: Math.round(m.percent), awarded: m.awarded, available: m.available }));
  const focus = mastery
    .filter((m) => m.percent < 70)
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 3)
    .map((m) => ({ name: m.name, subject: m.subject, percent: Math.round(m.percent), awarded: m.awarded, available: m.available }));

  const bySubject = Array.from(new Set(results.map((r) => r.subject))).map((subject) => {
    const rs = results.filter((r) => r.subject === subject);
    const average = mean(rs.map((r) => r.percent)) ?? 0;
    const verdict =
      average >= 80 ? "Strong" : average >= 65 ? "Secure" : average >= 50 ? "Getting there" : "Needs support";
    return { subject, tests: rs.length, average, grade: capAs(gradeLetter(average), isAsStudent(student.id)), verdict };
  });
  const upcoming = testsForStudent(db, student)
    .filter((t) => !handed.has(t.id) && new Date(t.closesAt).getTime() >= Date.now())
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt))
    .slice(0, 3)
    .map((t) => ({ title: t.title, closes: dayOf(t.closesAt) }));

  const subjects = student.subjectIds
    .map((id) => db.subjects.find((s) => s.id === id)?.name)
    .filter((s): s is string => !!s);
  if (!subjects.length) subjects.push(...Array.from(new Set(results.map((r) => r.subject))));

  // Plain sentences a parent can read in ten seconds: what was done, how it
  // went, and the one best and one weakest topic, with marks.
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const stillOpen = setTests.length - handedIn - missed.length;
  const sentences: string[] = [];
  if (setTests.length) {
    sentences.push(
      `This month ${firstName} handed in ${handedIn} of the ${setTests.length} tests set` +
        (missed.length ? `, missed ${missed.length}` : "") +
        (stillOpen > 0 ? `, and ${stillOpen} ${stillOpen === 1 ? "is" : "are"} still open` : "") +
        ".",
    );
  } else if (results.length) {
    sentences.push(`This month ${firstName} had ${results.length} test${results.length === 1 ? "" : "s"} marked.`);
  }
  if (average != null) {
    let t = `${firstName}'s average was ${Math.round(average)}%`;
    if (change != null && Math.abs(change) >= 2) t += `, and ${change > 0 ? "up" : "down"} ${Math.abs(Math.round(change))} points on last month`;
    sentences.push(`${t}.`);
  }
  if (strengths[0] || focus[0]) {
    const best = strengths[0] ? `Best topic: ${strengths[0].name} (${strengths[0].awarded} of ${strengths[0].available} marks).` : "";
    const worst = focus[0] ? `Needs most work: ${focus[0].name} (${focus[0].awarded} of ${focus[0].available} marks).` : "";
    sentences.push([best, worst].filter(Boolean).join(" "));
  }
  const summary = sentences.length ? sentences.join(" ") : `No marked work for ${firstName} this month yet.`;


  // Syllabus covered: chapters whose notes were out by the end of the month, and how many came out this month.
  const monthStart = Date.parse(`${month}-01T00:00:00+05:00`);
  const monthEnd = Date.parse(`${shiftMonth(month, 1)}-01T00:00:00+05:00`) - 1;
  const before = new Map(syllabusProgress(db, student, monthStart - 1).map((b) => [b.key, b.covered]));
  const progress = syllabusProgress(db, student, monthEnd);
  const multiLevel = new Set(progress.map((b) => b.level)).size > 1;
  const syllabus = progress.map((b) => ({
    label: multiLevel ? `${LEVEL_SHORT[b.level]} ${b.subject}` : b.subject,
    covered: b.covered,
    total: b.total,
    added: b.covered - (before.get(b.key) ?? 0),
    latest: b.latest?.name ?? null,
  }));

  // The newest chapter taught this month.
  const fresh = progress.filter((b) => b.latest && b.covered > (before.get(b.key) ?? 0)).map((b) => b.latest!.name);

  // Advice a parent can act on (Hamza, 2026-12-01: "more specific"): the exact
  // topic, test, marks and date, plus one thing to do about it. Each line is
  // "Label: detail" and must fit two short lines on the PDF.
  const GENERIC = /^(general|full syllabus|mixed|mixed topics|revision|unit \d+|paper \d+)$/i;
  const topicOf = (q: { topic: string }) => q.topic.trim() || "General";
  // The test this month where a weak topic lost the most marks.
  const worstTestFor = (f: ReportTopic) => {
    let best: { title: string; lost: number } | null = null;
    for (const sub of monthSubs) {
      const t = testById(db, sub.testId);
      if (!t || t.subject.trim() !== f.subject) continue;
      let lost = 0;
      for (const q of t.questions) {
        if (topicOf(q).toLowerCase() !== f.name.toLowerCase()) continue;
        const a = sub.answers.find((x) => x.questionId === q.id);
        if (a && typeof a.marksAwarded === "number") lost += q.marks - a.marksAwarded;
      }
      if (lost > 0 && (!best || lost > best.lost)) best = { title: t.title, lost };
    }
    return best;
  };
  // The first weak topic gets the full plan; a second one gets a shorter line so the two never read the same.
  const practise = (f: ReportTopic, first: boolean) => {
    const lost = f.available - f.awarded;
    const marks = lost === f.available ? `lost all ${lost} marks` : `lost ${lost} of ${f.available} marks`;
    const where = worstTestFor(f);
    const todo = first ? "Redo those questions, then 2 past paper questions on it" : "Read my notes on it again before the next test";
    if (GENERIC.test(f.name)) {
      return where ? `${where.title}: ${marks}. ${first ? "Redo the questions that lost marks, then 2 past paper questions like them" : todo}` : `${f.subject}: ${marks}. ${todo}`;
    }
    return `${f.name}: ${marks}${where ? ` in ${where.title}` : ""}. ${todo}`;
  };
  const steps: string[] = [];
  if (focus[0]) steps.push(practise(focus[0], true));
  const next = testsForStudent(db, student)
    .filter((t) => !handed.has(t.id) && new Date(t.closesAt).getTime() >= Date.now())
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0];
  if (next) {
    const topics = Array.from(new Set(next.questions.map(topicOf).filter((n) => !GENERIC.test(n)))).slice(0, 2);
    steps.push(`Next test: ${next.title}, due ${fmt(dayOf(next.closesAt))}.` + (topics.length ? ` Revise ${topics.join(" and ")}` : " Revise this month's notes"));
  }
  if (missed.length) {
    const more = missed.length > 1 ? ` and ${missed.length - 1} more` : "";
    steps.push(`Catch up: ${missed[0].title} (missed ${fmt(missed[0].closed)})${more}. Work through ${missed.length > 1 ? "them" : "it"} this week`);
  }
  if (attendance && attendance.percent < 85) {
    const gone = attendance.days.filter((d) => d.status === "absent").map((d) => fmt(d.date));
    steps.push(gone.length ? `Attendance: missed class on ${gone.slice(0, 3).join(", ")}${gone.length > 3 ? ` and ${gone.length - 3} more` : ""}. Every class from here counts` : "Attendance: aim for every class from here");
  }
  if (focus[1]) steps.push(practise(focus[1], false));
  if (fresh.length) steps.push(`New this month: ${fresh[0]}. Try 2 past paper questions on it this week`);
  const nextSteps = steps;

  return {
    name,
    firstName,
    cohort: cohortById(db, student.cohortId)?.name ?? null,
    subjects,
    month,
    monthLabel: monthLabel(month),
    summary,
    average,
    grade: average != null ? capAs(gradeLetter(average), isAsStudent(student.id)) : null,
    prevAverage,
    change,
    set: setTests.length,
    handedIn,
    awaiting,
    attendance,
    results,
    strengths,
    focus,
    bySubject,
    upcoming,
    missed,
    dots: setTests
      .toSorted((a, b) => a.closesAt.localeCompare(b.closesAt))
      .map((t) => (handed.has(t.id) ? "done" : new Date(t.closesAt).getTime() < Date.now() ? "missed" : "open")),
    headline:
      average == null
        ? "A fresh start"
        : change != null && change >= 5
          ? "Improving"
          : average >= 80
            ? "A strong month"
            : average >= 65
              ? "Steady progress"
              : average >= 50
                ? "Getting there"
                : "Needs support",
    nextSteps: nextSteps.slice(0, 3),
    teacherNote: teacherNote.trim(),
    asOnly: isAsStudent(student.id),
    syllabus,
  };
}

// ---- The parent's link --------------------------------------------------
/**
 * A report link works for 7 days from the moment Hamza sends it (Hamza,
 * 2026-11-12: "from when I send it"). The date is stored on the row as
 * `expires_at`; the public lookup (`report_by_token`) and the report page both
 * refuse the link after it. Pakistan has no daylight saving, so 7 days is
 * always exactly 168 hours.
 */
export const REPORT_LINK_DAYS = 7;
const DAY_MS = 86_400_000;

/** When a link sent at `sentAt` stops working, as an ISO timestamp. */
export function reportLinkExpiry(sentAt: Date | number | string = Date.now()): string {
  return new Date(new Date(sentAt).getTime() + REPORT_LINK_DAYS * DAY_MS).toISOString();
}

/** True while the link still works. A missing or unreadable date counts as finished. */
export function isReportLinkLive(expiresAt: string | null | undefined, now: number = Date.now()): boolean {
  const t = expiresAt ? new Date(expiresAt).getTime() : NaN;
  return Number.isFinite(t) && t > now;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * The day a link stops, in Pakistan time and a fixed English format, so the
 * server's or laptop's own settings never change it: "Thursday 19 November"
 * (long, for parents) or "19 Nov" (short, for Hamza).
 */
export function reportLinkDay(expiresAt: string | number | Date, style: "long" | "short" = "long"): string {
  const d = new Date(expiresAt);
  if (!Number.isFinite(d.getTime())) return "";
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(d)
    .split("-")
    .map(Number);
  const month = MONTHS[m - 1];
  if (style === "short") return `${day} ${month.slice(0, 3)}`;
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]} ${day} ${month}`;
}
