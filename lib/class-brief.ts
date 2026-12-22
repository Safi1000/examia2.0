import type { Student, Submission, Test } from "@/types";
import type { Database } from "@/lib/data/seed";
import { countedDays, eligibleStudents, homeworkSetFor, startedMs } from "@/lib/data/selectors";
import { gradeSubmission } from "@/lib/grading";
import { sameSubject } from "@/lib/performance";
import { displayName } from "@/lib/display-name";
import { takesLevelSubject } from "@/lib/levels";
import { levelOf, type DaySlot } from "@/lib/timetable";
import { ENOUGH, FAR, addTopics, partKeys, partsOf, pct, sheetTotal, topicMarks, type Hand, type PartList, type TopicMarks } from "@/lib/mark-data";

/**
 * The class at a glance before it starts, and what the assistant works from:
 * the last tests, homework, attendance and topics of each student, each with
 * the marks it stands on. Everything here is worked out from the portal's data.
 */
export type TestLine = { id: string; name: string; date: string; got: number | null; of: number; /** Handed in, result not out yet. */ waiting: boolean };
export type Kid = {
  id: string;
  name: string;
  photo?: string;
  tests: TestLine[];
  homework: { name: string; done: boolean }[];
  classes: { date: string; here: boolean }[];
  topics: TopicMarks[];
  weak?: TopicMarks;
  /** Why to speak to them, or "". */
  speak: string;
  hand?: Hand | null;
};
type Lists = Record<string, PartList | null>;
const DAY = 86_400_000;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });
/** Labels that name a whole paper, not a topic. */
const VAGUE = /^(general|mixed|full|whole|all|past paper|paper|class test|test|syllabus|questions?)\b|full syllabus/i;

/** The level and subject of a test, to name the topics of its paper. */
export function markHint(db: Pick<Database, "classes">, test: Pick<Test, "classId" | "subject"> | null | undefined) {
  const cls = db.classes.find((c) => c.id === test?.classId);
  return { level: cls ? levelOf(cls) : null, subject: test?.subject ?? null };
}

/** Everyone in this class, a class taught together with it included. */
export function studentsInSlot(db: Database, slot: Pick<DaySlot, "classId" | "subjectId" | "joint">, students: Student[]): Student[] {
  const joint = slot.joint ? db.classes.filter((c) => levelOf(c) === slot.joint!.level).map((c) => c.id) : [];
  return students.filter((s) => [slot.classId, ...joint].some((c) => takesLevelSubject(s, c, slot.subjectId)));
}

/** The question lists the released and waiting papers of these tests need. */
export const testKeys = (tests: Test[]) => [...new Set(tests.flatMap((t) => t.questions.filter((q) => q.type !== "mcq").flatMap(partKeys)))];

/** One paper by topic: from the mark sheet where there is one, else from questions that name a real topic. */
export function paperTopics(test: Test, sub: Submission, hand: Hand | null | undefined, lists: Lists): TopicMarks[] {
  return addTopics(test.questions.map((q) => {
    const sheet = hand?.papers[sub.id]?.[q.id], list = sheet && partsOf(q, lists);
    const got = sub.answers.find((a) => a.questionId === q.id)?.marksAwarded;
    // A mark changed later by hand no longer matches the sheet: then the sheet is not used.
    if (list && sheet && Object.keys(sheet.marks).length && sheetTotal(list, sheet.marks).got === got) return topicMarks(list, sheet.marks);
    const topic = q.topic.trim();
    return topic && !VAGUE.test(topic) && typeof got === "number" ? [{ name: topic, got, of: q.marks }] : [];
  }));
}

/** The lowest and highest of this student's last results in the subject, or null with too few to say. */
export function usualRange(db: Database, studentId: string, test: Test, exceptSub?: string): [number, number] | null {
  const all = db.submissions
    .filter((s) => s.studentId === studentId && s.status === "released" && s.id !== exceptSub)
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))
    .flatMap((s) => {
      const t = db.tests.find((x) => x.id === s.testId);
      return t && sameSubject(t.subject, test.subject) ? [Math.round(gradeSubmission(t, s).percent)] : [];
    })
    .slice(0, 6);
  return all.length < 2 ? null : [Math.min(...all), Math.max(...all)];
}
export const farOff = (range: [number, number] | null, p: number) => !!range && (p <= range[0] - FAR || p >= range[1] + FAR);

/** A marked paper far from this student's usual: the assistant sends it to Hamza instead of releasing it. */
export function needsHamza(db: Database, test: Test, sub: Submission): boolean {
  return farOff(usualRange(db, sub.studentId, test, sub.id), Math.round(gradeSubmission(test, sub).percent));
}

/** Tests of this subject these students sat or should have sat, newest first. */
export function recentTests(db: Database, subject: string, nowMs: number, days = 120): Test[] {
  return db.tests
    .filter((t) => t.status !== "draft" && sameSubject(t.subject, subject) && +new Date(t.closesAt) < nowMs && +new Date(t.closesAt) > nowMs - days * DAY)
    .sort((a, b) => b.closesAt.localeCompare(a.closesAt));
}

export function kidOf(db: Database, s: Student, o: { subject: string; subjectId?: string; classId?: string; nowMs: number; hand?: Hand | null; lists: Lists; reasons?: string[] }): Kid {
  const mine = db.submissions.filter((x) => x.studentId === s.id);
  const sat = recentTests(db, o.subject, o.nowMs).filter((t) => mine.some((x) => x.testId === t.id && x.status !== "in_progress") || (eligibleStudents(db, t).some((x) => x.id === s.id) && startedMs(db, s, t.classId, t.subjectId) < +new Date(t.closesAt)));
  const line = (t: Test): TestLine => {
    const sub = mine.find((x) => x.testId === t.id && x.status !== "in_progress");
    const g = sub?.status === "released" ? gradeSubmission(t, sub) : null;
    return { id: t.id, name: t.title, date: day(t.closesAt), got: g ? g.awarded : null, of: g?.total ?? t.questions.reduce((n, q) => n + q.marks, 0), waiting: !!sub && !g };
  };
  const topics = addTopics(sat.flatMap((t) => mine.filter((x) => x.testId === t.id && x.status === "released").map((x) => paperTopics(t, x, o.hand, o.lists))));
  const homework = db.assignments
    .filter((a) => (!o.subjectId || !a.subjectId || a.subjectId === o.subjectId) && +new Date(a.dueAt) < o.nowMs && +new Date(a.dueAt) > o.nowMs - 60 * DAY && homeworkSetFor(db, s, a))
    .sort((a, b) => b.dueAt.localeCompare(a.dueAt))
    .slice(0, 5)
    .map((a) => ({ name: a.title, done: db.assignmentSubmissions.some((x) => x.assignmentId === a.id && x.studentId === s.id) }));
  const classes = countedDays(db, s.id)
    .filter((d) => !o.classId || !d.classId || d.classId === o.classId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6)
    .map((d) => ({ date: day(`${d.date}T12:00:00+05:00`), here: d.status !== "absent" }));
  const tests = sat.slice(0, 3).map(line).reverse();
  const marks = sat.map(line).filter((t) => t.got !== null).slice(0, 3).map((t) => pct({ got: t.got!, of: t.of }));
  const falling = marks.length === 3 && marks[0] <= (marks[1] + marks[2]) / 2 - 10;
  const last = tests.at(-1);
  const speak = o.reasons?.[0] ?? (falling ? "Marks falling" : last && last.got === null && !last.waiting ? "Did not sit the last test" : homework.length > 1 && !homework[0].done && !homework[1].done ? "Last 2 homeworks missing" : "");
  return {
    id: s.id, name: displayName(s.username) || s.username, photo: s.photoUrl, tests, homework, classes, topics, speak, hand: o.hand,
    weak: topics.filter((t) => t.of >= ENOUGH).sort((a, b) => pct(a) - pct(b))[0],
  };
}
