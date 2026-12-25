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
 *  - Tests, homework and classes a pause kept them from are left out
 *    (lib/monthly-report.ts, which also writes the line at the top).
 */
import type { Database } from "@/lib/data/seed";
import type { Test } from "@/types";
import {
  cohortById,
  joinedMs,
  studentById,
  submissionsForStudent,
  testById,
  testsForStudent,
} from "@/lib/data/selectors";
import { capAs, gradeLetter, gradeSubmission, isAsStudent, type GradeLetter } from "@/lib/grading";
import { topicMastery } from "@/lib/scoring";
import { displayName } from "@/lib/display-name";
import { syllabusProgress, topicalFor, type TopicalIndex } from "@/lib/syllabus-progress";
import { deckCards, drillsFor } from "@/lib/report-practice";
import { SITE_URL } from "@/lib/seo";
import { LEVEL_SHORT, bookFor, matchChapter, subjectOfName, type NoteSubject } from "@/lib/notes-library";
import { readState, type NoteQuiz } from "@/lib/note-quiz";
import type { NoteActivity } from "@/lib/activity";
import { monthDays, monthHomework, monthTests, reportHeadline, type MonthHomework, type PauseSpell } from "@/lib/monthly-report";

/** What the student read: pages and time per note (the activity tracker) and quick check scores. */
export interface ReportReading {
  notes: Record<string, NoteActivity>;
  quiz: Record<string, NoteQuiz>;
}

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

export interface PlanStep {
  kind: "redo" | "notes" | "papers" | "cards" | "drill" | "test" | "recording" | "homework";
  text: string;
  /** A page on the site (topical past papers). */
  href?: string;
}

/** One thing to work on: the topic or task, why (marks, test, date), and exactly what to do. */
export interface PlanItem {
  title: string;
  subject: string;
  why: string;
  steps: PlanStep[];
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
  /** Homework that fell due this month. Null when there was none. */
  homework: MonthHomework | null;
  /** Every test set this month, in closing order: handed in, missed, or still open. */
  dots: Array<"done" | "missed" | "open">;
  /** A short handwritten headline for the month. */
  headline: string;
  /** Short lines for the PDF's Next box, one per plan item. */
  nextSteps: string[];
  /** The full study plan behind the Next lines. */
  plan: PlanItem[];
  teacherNote: string;
  /** AS-only student: the grade scale tops out at A. */
  asOnly: boolean;
  /** How far through the syllabus each subject is, from the notes released by the end of the month. */
  syllabus: Array<{
    label: string;
    covered: number;
    total: number;
    added: number;
    latest: string | null;
    /** Chapters out whose notes the student has read (null: reading not known). */
    read: number | null;
    /** Quick checks done this month on this subject's notes, average percent (null: none). */
    quiz: number | null;
  }>;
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

export function reportData(db: Database, studentId: string, month: string, teacherNote = "", topical: TopicalIndex | null = null, reading: ReportReading | null = null, pauses: PauseSpell[] = []): ReportData | null {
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

  // Work set this month: tests for this student that closed in the month, without any a pause kept them from.
  const setTests: Test[] = monthTests(db, student, month, pauses, Date.now());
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
  const days = monthDays(db, student.id, month, pauses);
  const present = days.filter((d) => d.status === "present").length;
  const late = days.filter((d) => d.status === "late").length;
  const absent = days.filter((d) => d.status === "absent").length;
  // A figure Hamza typed wins (as on the Attendance page); the day counts still show.
  const register = days.map((d) => ({ date: d.date, status: d.status }));
  // A late counts as half a day present, as on the Attendance page.
  const percentOf = (list: typeof days) =>
    list.length ? round1((list.reduce((n, d) => n + (d.status === "present" ? 1 : d.status === "late" ? 0.5 : 0), 0) / list.length) * 100) : null;
  const lastMonth = shiftMonth(month, -1);
  const last =
    db.attendanceMonths.find((a) => a.studentId === student.id && a.month.slice(0, 7) === lastMonth)?.percent ?? percentOf(monthDays(db, student.id, lastMonth, pauses));
  const percent = typed?.percent ?? percentOf(days);
  const attendance = percent === null ? null : { percent, present, late, absent, days: register, last };
  const homework = monthHomework(db, student, month, pauses, Date.now());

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
    read: reading ? b.chapters.filter((c) => c.out && (c.noteIds ?? []).some((id) => readState(reading.notes[id], reading.quiz[id]) === "read")).length : null,
    quiz: (() => {
      if (!reading) return null;
      const ids = new Set(b.chapters.flatMap((c) => c.noteIds ?? []));
      const done = [...ids].map((id) => reading.quiz[id]).filter((q): q is NoteQuiz => !!q && q.at >= monthStart && q.at <= monthEnd);
      return done.length ? Math.round((done.reduce((n, q) => n + q.s / Math.max(1, q.n), 0) / done.length) * 100) : null;
    })(),
  }));


  // The study plan (Hamza, 2026-12-01: "much more specific": recordings,
  // notes, past papers, drills). Each item names the topic, why it is there
  // (marks, test, date) and the exact things to do: the notes chapter, the
  // topical past paper page with its question count, the app's flashcards and
  // number drills on it, the class recording. Only things that exist are named.
  const GENERIC = /^(general|full syllabus|mixed|mixed topics|revision|unit \d+|paper \d+)$/i;
  const topicOf = (q: { topic: string }) => q.topic.trim() || "General";
  const site = (path: string) => `${SITE_URL}${path}`;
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
  // A topic or test name to the student's own notes chapter, through the book for that subject.
  const chapterFor = (subject: string, ...names: string[]) => {
    const want = subjectOfName(subject);
    const shelf = progress.find((b) => b.subject === want);
    const book = shelf ? bookFor(shelf.level, shelf.subject as NoteSubject) : null;
    if (!shelf || !book) return null;
    for (const n of names) {
      if (!n || GENERIC.test(n)) continue;
      const ref = matchChapter(book, n);
      if (!ref || ref.unit) continue;
      const ch = shelf.chapters.find((c) => c.num === ref.num);
      if (ch) return { shelf, ch };
    }
    return null;
  };
  // Everything there is to practise one chapter with, as plan steps.
  const resources = (subject: string, names: string[], papers = 10): PlanStep[] => {
    const hit = chapterFor(subject, ...names);
    const out: PlanStep[] = [];
    if (!hit) return out;
    const { shelf, ch } = hit;
    const subj = shelf.subject as NoteSubject;
    if (ch.out) out.push({ kind: "notes", text: `Read my notes on ${ch.num} ${ch.name} again (Notes, in the portal)` });
    const tp = topicalFor(topical, shelf.paperCode, ch.num);
    if (tp) out.push({ kind: "papers", text: `Do ${Math.min(papers, tp.count)} of the ${tp.count} past paper questions on this topic`, href: site(tp.href) });
    const cards = deckCards(subj, shelf.level, ch.num);
    if (cards) out.push({ kind: "cards", text: `Go through the ${cards} flashcards on this topic in the Hamza Teaches app` });
    const drills = drillsFor(subj, shelf.level, ch.name, ...names);
    if (drills.length) out.push({ kind: "drill", text: `Number drill${drills.length > 1 ? "s" : ""} in the app: ${drills.join(" and ")}, until 8 of 10 are right` });
    return out;
  };
  const plan: PlanItem[] = [];
  focus.slice(0, 2).forEach((f, i) => {
    const lost = f.available - f.awarded;
    const where = worstTestFor(f);
    const generic = GENERIC.test(f.name);
    const title = generic ? (where?.title ?? f.subject) : f.name;
    const marks = lost === f.available ? `Lost all ${lost} marks` : `Lost ${lost} of ${f.available} marks`;
    const steps: PlanStep[] = [];
    if (where) steps.push({ kind: "redo", text: `Redo the questions that lost marks in ${where.title}, without looking at the answers first` });
    steps.push(...resources(f.subject, [f.name, where?.title ?? ""], i === 0 ? 10 : 5));
    plan.push({ title, subject: f.subject, why: `${marks}${where && !generic ? ` in ${where.title}` : ""}`, steps });
  });
  const next = testsForStudent(db, student)
    .filter((t) => !handed.has(t.id) && new Date(t.closesAt).getTime() >= Date.now())
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0];
  if (next) {
    const topics = Array.from(new Set(next.questions.map(topicOf).filter((n) => !GENERIC.test(n)))).slice(0, 2);
    const steps: PlanStep[] = [];
    if (topics.length) steps.push({ kind: "test", text: `Revise ${topics.join(" and ")}` });
    steps.push(...resources(next.subject, [...topics, next.title], 5).filter((r) => r.kind !== "drill"));
    plan.push({ title: `Next test: ${next.title}`, subject: next.subject, why: `Due ${fmt(dayOf(next.closesAt))}`, steps });
  }
  if (missed.length) {
    plan.push({
      title: missed.length === 1 ? `Missed test: ${missed[0].title}` : `${missed.length} missed tests`,
      subject: "",
      why: missed.length === 1 ? `Closed ${fmt(missed[0].closed)}` : missed.slice(0, 3).map((m) => `${m.title} (${fmt(m.closed)})`).join(", "),
      steps: [{ kind: "test", text: `Work through ${missed.length === 1 ? "it" : "them"} at home this week, timed, as in the exam` }],
    });
  }
  const gone = attendance ? attendance.days.filter((d) => d.status === "absent").map((d) => fmt(d.date)) : [];
  if (gone.length) {
    plan.push({
      title: `Missed lesson${gone.length > 1 ? "s" : ""}`,
      subject: "",
      why: `${gone.slice(0, 4).join(", ")}${gone.length > 4 ? ` and ${gone.length - 4} more` : ""}`,
      steps: [{ kind: "recording", text: `Message me to reopen the recording${gone.length > 1 ? "s" : ""}, then watch with the notes open` }],
    });
  }
  // With nothing marked, homework is the work a parent can see, so it leads; otherwise only what is still owed is worth a line.
  if (homework && (!results.length || homework.owed.length)) {
    const { set, handed: sent, owed } = homework;
    const item: PlanItem = {
      title: "Homework",
      subject: "",
      why: `${sent} of ${set} handed in`,
      steps: owed.length ? [{ kind: "homework", text: `Still to hand in: ${owed.slice(0, 2).join(", ")}${owed.length > 2 ? ` and ${owed.length - 2} more` : ""}` }] : [],
    };
    if (results.length) plan.push(item);
    else plan.unshift(item);
  }
  const freshShelf = progress.find((b) => b.latest && b.covered > (before.get(b.key) ?? 0));
  if (freshShelf?.latest && plan.length < 4) {
    const ch = freshShelf.latest;
    plan.push({ title: `New this month: ${ch.num} ${ch.name}`, subject: freshShelf.subject, why: "Taught this month", steps: resources(freshShelf.subject, [ch.name], 5).filter((r) => r.kind !== "notes") });
  }

  // The PDF's "Next" box has room for three short lines: the first two things from each item.
  const short: Record<PlanStep["kind"], (s: PlanStep) => string> = {
    redo: () => "redo them",
    notes: (s) => `notes ${s.text.match(/on (\d+(?:\.\d+)+)/)?.[1] ?? ""}`.trim(),
    papers: (s) => `${s.text.match(/^Do (\d+)/)?.[1] ?? ""} topical past paper questions`,
    cards: (s) => `${s.text.match(/the (\d+) flashcards/)?.[1] ?? ""} flashcards`,
    drill: (s) => s.text.replace(/^Number drills? in the app: /, "").replace(/, until.*$/, "") + " drill",
    test: (s) => (s.text.charAt(0).toLowerCase() + s.text.slice(1)).replace(/ and .*$/, ""),
    recording: () => "ask me to reopen the recording",
    homework: (s) => s.text,
  };
  const nextSteps = plan.map((p) => {
    const bits = p.steps.slice(0, 3).map((st) => short[st.kind](st));
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    // The test's name is already under Latest results, so the PDF line leaves it out.
    const why = p.why.replace(/^(Lost .+? marks) in .+$/, "$1");
    // Only these openings are mine to lower: a list of missed tests starts with a test's own name.
    const lead = /^(Lost|Due|Closed|Taught) /.test(why) ? `${why.charAt(0).toLowerCase()}${why.slice(1)}` : why;
    return `${p.title}: ${lead}.${bits.length ? ` ${cap(bits.join(", "))}` : ""}`;
  });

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
    homework,
    dots: setTests
      .toSorted((a, b) => a.closesAt.localeCompare(b.closesAt))
      .map((t) => (handed.has(t.id) ? "done" : new Date(t.closesAt).getTime() < Date.now() ? "missed" : "open")),
    headline: reportHeadline({
      average,
      change,
      // A figure Hamza typed wins here too, over the day counts.
      classes: !attendance ? null : typed ? { came: 0, missed: 0, percent: typed.percent } : { came: present + late, missed: absent, percent: attendance.percent },
      tests: { set: setTests.length, missed: missed.length },
      homework,
      isNew: joinedMs(student) > 0 && monthOf(student.createdAt) === month,
    }),
    nextSteps: nextSteps.slice(0, 3),
    plan,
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
