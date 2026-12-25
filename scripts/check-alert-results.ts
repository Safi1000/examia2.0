/**
 * Checks what counts as an alert answered, who goes on the list of names to
 * speak to, and what the teacher bell rings for. Run from site/:
 *   JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-alert-results.ts < /dev/null
 */
import { alertTotals, followAlerts, thingOf, unanswered, type AlertRow } from "@/lib/alert-results";
import { SPEAK_MAX, alertLine, speakLine, speakTo, type AttentionRow, type Reason } from "@/lib/attention";
import { teacherNeeds } from "@/lib/teacher-needs";
import { isReopenAsk, reopenAsk } from "@/lib/reopen-ask";
import { liveSlotsOn, slotKey } from "@/lib/timetable";
import { createSeed, type Database } from "@/lib/data/seed";
import { testForStudent } from "@/lib/data/selectors";
import { gradeSubmission } from "@/lib/grading";
import { earlierOf } from "@/lib/student-alerts";
import type { Activity, Student } from "@/types";

let bad = 0;
const is = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? "ok  " : "BAD ", name, ok ? "" : `| got ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
};
const T = (d: string) => Date.parse(`2026-12-${d.slice(0, 2)}T${d.slice(3)}:00+05:00`);
const iso = (d: string) => new Date(T(d)).toISOString();
const st = (id: string) => ({ id, username: id, cohortId: "co", classIds: ["cl"], subjectIds: ["eco"], createdAt: iso("01 09:00") }) as unknown as Student;
const now = T("10 12:00");

const db = {
  students: ["zoya", "bilal"].map(st),
  cohorts: [{ id: "co", name: "June", active: true }],
  classes: [{ id: "cl", name: "A-Levels (AS)", createdAt: "" }],
  subjects: [{ id: "eco", name: "Economics", createdAt: "" }],
  tests: [
    { id: "t1", title: "Class Test #4", cohortId: "co", closesAt: iso("09 22:00"), opensAt: iso("09 17:00"), questions: [{ id: "q1", type: "photo" }] },
    { id: "t2", title: "Class Test #5", cohortId: "co", closesAt: iso("10 22:00"), opensAt: iso("10 09:00"), questions: [] },
  ],
  assignments: [{ id: "a1", title: "Elasticity", dueAt: iso("09 21:00") }],
  submissions: [{ id: "s1", testId: "t1", studentId: "bilal", status: "submitted", submittedAt: iso("09 18:00"), answers: [{ questionId: "q1", type: "photo", photoUrls: [] }] }],
  assignmentSubmissions: [{ id: "h1", assignmentId: "a1", studentId: "zoya", submittedAt: iso("09 20:00") }],
  attendanceDays: [], activities: [], remindersSent: [], reports: [],
} as unknown as Database;
const slot = liveSlotsOn(db, "2026-12-08")[0];
const key = slotKey(slot);
const row = (studentId: string, kind: string, ref: string, at: string): AlertRow => ({ studentId, kind, ref, at: T(at) });
const log = [
  row("zoya", "tests", "open:t1", "09 16:30"), row("zoya", "tests", "close:t1", "09 20:00"), row("bilal", "tests", "close:t1", "09 17:30"),
  row("zoya", "tests", "close:t2", "10 11:00"),
  row("zoya", "assignments", "due:a1", "09 14:30"), row("bilal", "assignments", "due:a1", "09 14:30"),
  row("zoya", "classes", `start:${key}`, "08 19:01"), row("bilal", "classes", `start:${key}`, "08 19:01"),
  row("bilal", "nudge", "2026-12-04", "07 14:30"),
  row("zoya", "results", "s9", "09 09:00"), row("gone", "tests", "close:t1", "09 20:00"),
];
const opts = { students: new Set(["zoya", "bilal"]), joins: [{ studentId: "bilal", date: slot.date, classId: "cl", subjectId: "eco", joinedAt: iso("08 19:10") }], joinsOk: true, profiles: {}, profilesReady: true, lastHere: new Map([["bilal", T("09 18:00")]]), nowMs: now };
const things = followAlerts(db, log, opts as never);
const state = (who: string, k: string) => things.filter((t) => t.studentId === who && t.key === k).map((t) => t.state).join();

is("a result has nothing to answer", thingOf("results", "s9"), null);
is("two alerts about one test are one thing", things.filter((t) => t.studentId === "zoya" && t.key === "t1").length, 1);
is("test not handed in: no answer", state("zoya", "t1"), "none");
is("test handed in: done", state("bilal", "t1"), "done");
is("test still open: waiting", state("zoya", "t2"), "waiting");
is("homework in / not in", [state("zoya", "a1"), state("bilal", "a1")], ["done", "none"]);
is("class joined / not joined", [state("bilal", key), state("zoya", key)], ["done", "none"]);
is("came back after the nudge", things.find((t) => t.group === "away")?.state, "done");
is("someone not on the list is left out", things.some((t) => t.studentId === "gone"), false);
is("joins not read: classes are left out, never called missed", followAlerts(db, log, { ...opts, joinsOk: false } as never).some((t) => t.group === "class"), false);
is("the week: waiting is not counted", alertTotals(things, now).find((t) => t.group === "test"), { group: "test", done: 1, of: 2 });
is("a class not joined is not a reason by itself", unanswered(things, "zoya").map((t) => t.key), ["t1"]);

const why = (kind: Reason["kind"], label: string): Reason => ({ kind, label, parent: null });
const att = (id: string, score: number, reasons: Reason[], more = {}) => ({ student: st(id), score, reasons, isNew: false, newSinceCheck: false, hadClass: false, rotation: false, daysSinceCheck: null, absentSubject: null, ...more }) as unknown as AttentionRow;
const two = [why("missed_test", "Missed Class Test #4"), why("absent_streak", "Missed the last 3 Economics classes")];
const many = ["a", "b", "c", "d", "e", "f", "g"].map((id, i) => att(id, 20 - i, two));
const list = speakTo({ problems: [...many, att("low", 2, [why("low_score", "Last test 41%")])], minor: [], newcomers: [att("new", 0, [], { isNew: true })] }, []);
is("five names at most", list.top.length, SPEAK_MAX);
is("a new student keeps a place", list.top.map((r) => r.student.id), ["a", "b", "c", "d", "new"]);
is("everyone else is under it, once", list.rest.map((r) => r.student.id), ["e", "f", "g", "low"]);
const quiet = speakTo({ problems: [att("zoya", 3, [why("missed_test", "Missed Class Test #4")]), att("bilal", 3, [why("missed_test", "Missed X")])], minor: [], newcomers: [] }, things.filter((t) => t.studentId === "zoya"));
is("one missed test after an alert is enough; without one it isn't", quiet.top.map((r) => r.student.id), ["zoya"]);
is("the sentence, heaviest first", speakLine(att("a", 9, two, { absentSubject: { subjects: ["Economics"], missed: 3, days: [], fine: ["Accounting"] } })), "Missed the last 3 Economics classes. Missed Class Test #4. Still comes to Accounting.");
is("a new student", speakLine(att("n", 0, [], { isNew: true })), "New this week. Not in a class yet.");
is("the alert line", alertLine(quiet.top[0], false), "Phone alert on Wed 9 Dec, no answer.");
is("alerts off", alertLine(quiet.top[0], true), "Phone alerts are off, so only a message reaches them.");

const ask = { ...reopenAsk({ id: "t1", title: "Class Test #4" }, { id: "zoya", username: "zoya" }), id: "k", audience: "admin", createdAt: iso("10 09:00"), readBy: [], clearedBy: [] };
is("an ask is told apart from a real start", [isReopenAsk(ask as never), isReopenAsk({ type: "test_started", link: "/admin/tests/t1" })], [true, false]);
const opened = { id: "o", type: "notes_accessed", title: "zoya opened Notes", studentId: "zoya", audience: "admin", createdAt: iso("10 10:00"), readBy: [], clearedBy: [] };
const needs = (acts: unknown[], staff: never[] | null = null) => teacherNeeds({ ...db, activities: acts } as never, now, staff).map((n) => n.title);
is("the bell: an ask, a paper with no pages, homework to reply to", needs([opened, ask]).sort(), ["1 homework to reply to", "No pages from Bilal", "Zoya asked for a test again"]);
is("opened Notes never rings it", needs([opened]).some((t) => t.includes("Notes")), false);
is("opened again: the ask goes", needs([ask, { ...opened, id: "r", type: "test_reopened", testId: "t1", audience: "student", link: `/tests#until=${encodeURIComponent(iso("12 21:00"))}`, createdAt: iso("10 11:00") }]).some((t) => t.includes("asked")), false);
is("an assistant sees only their parts", needs([ask], ["homework"] as never), ["1 homework to reply to"]);

// The student's side: what an alert comes to now.
const seed = createSeed();
const done = seed.submissions.find((s) => s.status === "released" && testForStudent(seed, s.testId, s.studentId))!;
const paper = seed.tests.find((t) => t.id === done.testId)!;
const g = gradeSubmission(testForStudent(seed, done.testId, done.studentId)!, done);
const alert = (id: string, type: string, testId?: string) => ({ id, type, title: `Alert ${id}`, description: "Words", testId, createdAt: iso("09 09:00"), readBy: [], clearedBy: [] }) as unknown as Activity;
const lines = earlierOf(seed, [alert("1", "result_released", done.testId), alert("2", "test_created", done.testId), alert("3", "announcement")], done.studentId, Date.now());
is("a result shows the mark, once per test", lines.map((e) => [e.title, e.line, e.done]), [[paper.title, `${g.awarded} out of ${g.total}`, true], ["Alert 3", "Words", false]]);
console.log("     ", lines[0]?.title, "|", lines[0]?.line);

console.log(bad ? `${bad} BAD` : "All good");
process.exit(bad ? 1 : 0);
