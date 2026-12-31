/**
 * Checks the monthly report rules (lib/monthly-report.ts) and how the reminder
 * list and the report use them: who gets a report, pauses, the line at the top,
 * and waiting for the fee date note. Made up students only.
 * Run: node scripts/check-monthly-report.mjs
 * Pure rules only: no network, no database.
 */
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const M = await jiti.import(`${root}/lib/monthly-report.ts`);
const { dueReminders } = await jiti.import(`${root}/lib/reminders.ts`);
const { reportData } = await jiti.import(`${root}/lib/report-data.ts`);

let pass = 0;
let fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return void pass++;
  fail++;
  console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
/** Pakistan time to a moment. */
const pk = (day, time = "12:00") => new Date(`${day}T${time}:00+05:00`).toISOString();
const ms = (day, time) => Date.parse(pk(day, time));

// ---- One made up school: two students' worth of December 2026 ---------------------
const student = (id, over = {}) => ({ id, username: id, cohortId: "co", classIds: ["cl_as"], subjectIds: ["sj_acc"], createdAt: pk("2026-10-01"), whatsapp: "920000000000", ...over });
const test = (id, opens, closes) => ({ id, title: `Test ${id}`, subject: "Accounting", cohortId: "co", classId: "cl_as", subjectId: "sj_acc", status: "active", opensAt: opens, closesAt: closes, durationMinutes: 60, questions: [{ id: `${id}q`, topic: "Ledgers", marks: 10, type: "long", prompt: "" }], createdAt: opens });
const paper = (sid, testId, at, marks) => ({ id: `${sid}_${testId}`, testId, studentId: sid, status: "released", submittedAt: at, releasedAt: at, answers: [{ questionId: `${testId}q`, marksAwarded: marks }] });
const day = (sid, date, status) => ({ id: `${sid}_${date}`, studentId: sid, classId: "cl_as", date, status });
const work = (id, due) => ({ id, title: `Sheet ${id}`, attachments: [], dueAt: due, cohortId: "co", classId: "cl_as", subjectId: "sj_acc", createdAt: pk("2026-12-01") });
const db = (over = {}) => ({
  subjects: [{ id: "sj_acc", name: "Accounting" }], classes: [{ id: "cl_as", name: "AS Level" }], cohorts: [{ id: "co", name: "Group", active: true }],
  students: [], tests: [], submissions: [], assignments: [], assignmentSubmissions: [], attendanceDays: [], attendanceMonths: [], activities: [], announcements: [],
  reports: [], remindersSent: [], notes: [], noteAssignments: [], bank: [], ...over,
});
const access = (over = {}) => ({ paused: () => false, left: () => false, pauses: () => [], ...over });
const due = (d, day_, a = access(), time) => dueReminders(d, ms(day_, time), null, undefined, a).filter((r) => r.kind === "report_due").map((r) => r.label);

// ---- Pause dates ----------------------------------------------------------------
const t0 = pk("2026-12-06");
const t1 = pk("2026-12-12");
let p = M.startPause(undefined, false, t0);
eq("pause: the start is saved", p, [{ from: t0, to: null }]);
eq("pause pressed twice: the first start stays", M.startPause(p, true, t1), p);
eq("resume: the end is saved", M.endPause(p, true, t1), [{ from: t0, to: t1 }]);
eq("resume pressed twice: nothing added", M.endPause([{ from: t0, to: t1 }], false, pk("2026-12-13")), [{ from: t0, to: t1 }]);
eq("a pause undone at once never happened", M.endPause(p, true, pk("2026-12-06", "12:03")), []);
eq("a resume undone at once: the same pause goes on", M.startPause([{ from: t0, to: t1 }], false, pk("2026-12-12", "12:03")), p);
eq("old pause resumed: the start stays unknown", M.endPause(undefined, true, t1), [{ from: null, to: t1 }]);
eq("old pause given a new reason: no start is made up", M.startPause(undefined, true, t1), []);
eq("old leaver brought back: closed since the day they left", M.endPause(undefined, true, t1, t0), [{ from: t0, to: t1 }]);
eq("broken marks are ignored", [M.readPauses("x"), M.readPauses([1, null, {}, { from: "soon", to: null }]), M.readPauses(null)], [[], [], []]);
eq("the list never grows past 12", M.startPause(Array.from({ length: 12 }, (_, i) => ({ from: pk(`2026-0${(i % 9) + 1}-01`), to: pk(`2026-0${(i % 9) + 1}-02`) })), false, t0).length, 12);
eq("console: an old open pause shows with no start", M.pausesNow(undefined, true), [{ from: null, to: null }]);
eq("console: never paused shows nothing", M.pausesNow(undefined, false), []);
eq("console: an open pause is not doubled", M.pausesNow(p, true), p);

// ---- Which tests a pause excuses ------------------------------------------------------
const S = "sam";
const none = db();
const spell = [{ from: t0, to: t1 }];
const kept = (opens, closes, pauses = spell, d = none, now = ms("2026-12-20")) => M.closedByPause(d, S, pauses, { opensAt: opens, closesAt: closes }, now);
eq("closed during the pause: left out", kept(pk("2026-12-04"), pk("2026-12-08")), true);
eq("closed before the pause: still a miss", kept(pk("2026-12-01"), pk("2026-12-05")), false);
eq("open for days after they were back: still a miss", kept(pk("2026-12-07"), pk("2026-12-15")), false);
eq("closed hours after they were back: left out", kept(pk("2026-12-07"), pk("2026-12-12", "20:00")), true);
eq("opened after the pause: still a miss", kept(pk("2026-12-13"), pk("2026-12-14")), false);
eq("still paused: left out", kept(pk("2026-12-07"), pk("2026-12-15"), p), true);
eq("no pauses at all", kept(pk("2026-12-07"), pk("2026-12-15"), []), false);
const seen = db({ attendanceDays: [day(S, "2026-12-07", "absent")] });
const old = [{ from: null, to: t1 }];
eq("old pause: a test from before they were last seen is still a miss", kept(pk("2026-12-01"), pk("2026-12-05"), old, seen), false);
eq("old pause: a test after they were last seen is not claimed", kept(pk("2026-12-06"), pk("2026-12-10"), old, seen), true);
eq("old pause: a test after they were back is a miss", kept(pk("2026-12-12"), pk("2026-12-14"), old, seen), false);
eq("absent on the first pause day came before it: stays", M.absentByPause(spell, "2026-12-06"), false);
eq("absent inside the pause: left out", M.absentByPause(spell, "2026-12-08"), true);
eq("absent on the day they were back: left out", M.absentByPause(spell, "2026-12-12"), true);
eq("absent after: stays", M.absentByPause(spell, "2026-12-13"), false);
eq("old pause never hides an absence", M.absentByPause(old, "2026-12-08"), false);

// ---- The line at the top -----------------------------------------------------------------
const line = (over) => M.reportHeadline({ average: null, change: null, classes: null, tests: { set: 0, missed: 0 }, homework: null, isNew: false, ...over });
const cl = (came, missed) => ({ came, missed, percent: (came / (came + missed)) * 100 });
eq("good marks, hardly came", line({ average: 91, classes: cl(4, 14) }), "Good marks, classes to catch up on");
eq("low marks, hardly came", line({ average: 41, classes: cl(4, 14) }), "Classes to catch up on");
eq("improving but hardly came is not Improving", line({ average: 60, change: 12, classes: cl(4, 14) }), "Classes to catch up on");
eq("good marks, some classes missed", line({ average: 85, classes: cl(13, 5) }), "Good marks, a few classes missed");
eq("improving, some classes missed", line({ average: 60, change: 12, classes: cl(13, 5) }), "Improving, a few classes missed");
eq("one paper of four, 90%", line({ average: 90, classes: cl(18, 0), tests: { set: 4, missed: 3 } }), "Good marks, tests to catch up on");
eq("away from classes and tests", line({ classes: cl(3, 15), tests: { set: 2, missed: 2 } }), "Classes and tests to catch up on");
eq("one missed class is nothing to remark on", line({ average: 85, classes: cl(2, 1) }), "A strong month");
eq("came to all, strong", line({ average: 85, classes: cl(18, 0) }), "A strong month");
eq("came, improving", line({ average: 60, change: 6, classes: cl(18, 1) }), "Improving");
eq("came, steady", line({ average: 70, classes: cl(18, 1) }), "Steady progress");
eq("no register: marks alone", line({ average: 55 }), "Getting there");
eq("a typed low figure counts", line({ average: 90, classes: { came: 0, missed: 0, percent: 40 } }), "Good marks, classes to catch up on");
eq("nothing marked, came", line({ classes: cl(16, 2) }), "Good attendance");
eq("nothing marked, came, homework in", line({ classes: cl(16, 2), homework: { set: 3, handed: 3, owed: [] } }), "In class, homework all handed in");
eq("nothing marked, new", line({ classes: cl(3, 0), isNew: true }), "A fresh start");
eq("nothing marked, only homework", line({ homework: { set: 3, handed: 1, owed: ["a", "b"] } }), "Homework to catch up on");
eq("nothing marked, nothing else to say", line({ tests: { set: 3, missed: 1 } }), "The month in short");
const every = [];
for (const average of [null, 30, 55, 70, 90]) for (const change of [null, 8]) for (const classes of [null, cl(2, 16), cl(13, 5), cl(18, 0)]) for (const missed of [0, 2]) every.push(line({ average, change, classes, tests: { set: 2, missed } }));
eq("no line has a dash, a dot, we or a comparison", every.filter((x) => /[‐-―·←-⇿]|\w-\w|\b(we|us|our|class average|others|rest)\b/i.test(x)), []);
eq("no praise alone for someone hardly there", every.length > 0 && [30, 55, 70, 90].flatMap((average) => [null, 8].map((change) => line({ average, change, classes: cl(2, 16) }))).every((x) => /classes to catch up on/i.test(x)), true);

// ---- Who gets a report --------------------------------------------------------------------
const tests = [test("a", pk("2026-12-02"), pk("2026-12-05")), test("b", pk("2026-12-07"), pk("2026-12-10"))];
const students = [
  student("marked"), student("missed_all"), student("only_classes"), student("only_homework", { cohortId: "co2" }),
  student("new_in_january", { createdAt: pk("2027-01-02") }),
];
const school = db({
  cohorts: [{ id: "co", name: "Group", active: true }, { id: "co2", name: "Other", active: true }],
  students, tests,
  submissions: [paper("marked", "a", pk("2026-12-04"), 9)],
  attendanceDays: [day("only_classes", "2026-12-03", "present"), day("missed_all", "2026-12-03", "absent")],
  assignments: [{ ...work("h1", pk("2026-12-15")), cohortId: "co2" }],
});
eq("report day is the last day of the month", [due(school, "2026-12-30").length, due(school, "2026-12-31", access(), "00:05").length, due(school, "2026-12-31", access(), "23:55")[0]], [0, 4, "December 2026 report for Marked"]);
eq("the month and closing day, for short months, leap years and the year's end", ["2026-12-31", "2027-01-01", "2027-01-14", "2027-01-15", "2027-01-30", "2027-01-31", "2027-02-27", "2027-02-28", "2028-02-28", "2028-02-29", "2027-04-30"].map((d) => Object.values(M.reportingMonth(d)).join(" ")), [
  "2026-12 2027-01-14 true", "2026-12 2027-01-14 true", "2026-12 2027-01-14 true", "2027-01 2027-02-14 false", "2027-01 2027-02-14 false", "2027-01 2027-02-14 true",
  "2027-02 2027-03-14 false", "2027-02 2027-03-14 true", "2028-02 2028-03-14 false", "2028-02 2028-03-14 true", "2027-04 2027-05-14 true",
]);
eq("sent on report day: not offered again in January", due({ ...school, reports: [{ id: "r", studentId: "marked", month: "2026-12-01", token: "t", pdfUrl: "", createdAt: "", expiresAt: "", sentAt: pk("2026-12-31") }] }, "2027-01-02").length, 3);
eq("the 1st: every family with something true to say", due(school, "2027-01-01"), [
  "December 2026 report for Marked",
  "December 2026 report for Missed All (no marked test)",
  "December 2026 report for Only Classes (no marked test)",
  "December 2026 report for Only Homework (no marked test)",
]);
eq("just after midnight in Pakistan on the 1st", due(school, "2027-01-01", access(), "00:05").length, 4);
eq("the 14th still, the 15th no more", [due(school, "2027-01-14").length, due(school, "2027-01-15").length], [4, 0]);
eq("someone who left: none", due(school, "2027-01-01", access({ paused: (id) => id === "marked", left: (id) => id === "marked" })).length, 3);
eq("paused now: still gets December's", due(school, "2027-01-08", access({ paused: (id) => id === "marked", pauses: () => [{ from: pk("2027-01-06"), to: null }] }))[0], "December 2026 report for Marked (paused now)");
const allMonth = access({ pauses: (id) => (id === "missed_all" ? [{ from: pk("2026-12-01", "08:00"), to: pk("2026-12-31") }] : []) });
eq("paused all through December: nothing to report", due(school, "2027-01-01", allMonth).some((x) => /Missed All/.test(x)), false);
eq("sent already: not offered again", due({ ...school, reports: [{ id: "r", studentId: "marked", month: "2026-12-01", token: "t", pdfUrl: "", createdAt: "", expiresAt: "", sentAt: pk("2027-01-01") }] }, "2027-01-02").length, 3);
const log = (kind, ref, at, studentId = "marked") => ({ id: `${kind}${ref}`, studentId, kind, ref, sentAt: at });
const awayTo = (d) => ({ ...school, remindersSent: [log("away_until", d, pk("2026-12-28"))] });
eq("away till the 5th: waits, then offered", [due(awayTo("2027-01-05"), "2027-01-03").length, due(awayTo("2027-01-05"), "2027-01-06").length], [3, 4]);
eq("away past the 14th: offered now, never lost", due(awayTo("2027-01-20"), "2027-01-03").length, 4);

// ---- Waiting for papers to be checked -------------------------------------------------------------
const wrote = (sid, testId, at, over = {}) => ({ ...paper(sid, testId, at), status: "submitted", releasedAt: null, answers: [{ questionId: `${testId}q` }], ...over });
const rows = (d, day_, time, a = access()) => dueReminders(d, ms(day_, time), null, undefined, a).filter((r) => r.kind === "report_due");
const held = (...args) => rows(...args).filter((r) => r.waiting).map((r) => `${r.student.id}: ${r.waiting.map((w) => `${w.test.id} ${w.state}`).join(", ")}`);
const pile = (...subs) => ({ ...school, submissions: [...school.submissions, ...subs] });
eq("nothing waiting: no report is held", held(school, "2026-12-31"), []);
const one = pile(wrote("marked", "b", pk("2026-12-09")));
eq("one unchecked paper holds that student only", [held(one, "2026-12-31"), rows(one, "2026-12-31").length], [["marked: b mark"], 4]);
eq("still held on the 14th", held(one, "2027-01-14"), ["marked: b mark"]);
eq("marked but not released: still held, and says so", held(pile(wrote("marked", "b", pk("2026-12-09"), { answers: [{ questionId: "bq", marksAwarded: 0 }] })), "2026-12-31"), ["marked: b release"]);
eq("released: free to go", held(pile(paper("marked", "b", pk("2026-12-09"), 5)), "2026-12-31"), []);
eq("one of two checked: held for the other", held(pile(paper("missed_all", "a", pk("2026-12-04"), 5), wrote("missed_all", "b", pk("2026-12-09"))), "2026-12-31"), ["missed_all: b mark"]);
eq("held with nothing marked yet: the row does not say no marked test", rows(pile(wrote("missed_all", "b", pk("2026-12-09"))), "2026-12-31").find((r) => r.waiting).label, "December 2026 report for Missed All");
eq("a paper started and never handed in holds nothing", held(pile(wrote("marked", "b", pk("2026-12-09"), { status: "in_progress" })), "2026-12-31"), []);
eq("a paper whose test was deleted holds nothing", held(pile(wrote("marked", "gone", pk("2026-12-09"))), "2026-12-31"), []);
const more = (t, ...subs) => ({ ...pile(...subs), tests: [...tests, t] });
eq("November's and January's papers do not hold December", [
  held(more(test("nov", pk("2026-11-20"), pk("2026-11-25")), wrote("marked", "nov", pk("2026-11-24"))), "2026-12-31"),
  held(more(test("jan", pk("2027-01-02"), pk("2027-01-04")), wrote("marked", "jan", pk("2027-01-03"))), "2027-01-05"),
], [[], []]);
const over = test("over", pk("2026-12-29"), pk("2027-01-02"));
eq("handed in this month, test closes in the next: holds this month", held(more(over, wrote("marked", "over", pk("2026-12-30"))), "2027-01-03"), ["marked: over mark"]);
eq("a test open past the 14th never locks the report", held(more(test("long", pk("2026-12-29"), pk("2027-02-01")), wrote("marked", "long", pk("2026-12-30"))), "2027-01-03"), []);
const tonight = test("tonight", pk("2026-12-30"), pk("2026-12-31", "21:00"));
eq("a test still running on report day holds everyone it is for", held(more(tonight), "2026-12-31"), ["marked: tonight open", "missed_all: tonight open", "only_classes: tonight open"]);
eq("it has closed: only the papers handed in hold", held(more(tonight, wrote("marked", "tonight", pk("2026-12-31", "20:00"))), "2026-12-31", "21:05"), ["marked: tonight mark"]);
eq("a paused student is not waited for", held(more(tonight), "2026-12-31", "12:00", access({ pauses: (id) => (id === "marked" ? [{ from: pk("2026-12-30", "08:00"), to: null }] : []) })), ["missed_all: tonight open", "only_classes: tonight open"]);
const lateSitter = { ...one, activities: [{ id: "x", type: "test_reopened", testId: "b", studentId: "marked", createdAt: pk("2026-12-20"), title: "", description: "" }] };
eq("reopened for one student: never breaks", held(lateSitter, "2026-12-31").length, 1);

// ---- Waiting for the fee date note ------------------------------------------------------------
const noted = (at) => ({ ...school, remindersSent: [log("fee_note", "2027-01-05", at)] });
const offered = (d) => ["01", "05", "06", "08", "10", "11", "12", "14"].filter((x) => due(d, `2027-01-${x}`).some((l) => l.endsWith("for Marked")));
eq("note on 29 December: report from the 6th", offered(noted(pk("2026-12-29"))), ["06", "08", "10", "11", "12", "14"]);
eq("note on 4 January: a week later", offered(noted(pk("2027-01-04"))), ["11", "12", "14"]);
eq("note on 9 January: from the 12th at the latest", offered(noted(pk("2027-01-09"))), ["12", "14"]);
eq("last month's note does not hold it", offered(noted(pk("2026-12-02"))).length, 8);
eq("no note: from the 1st", offered(school).length, 8);
eq("note on 29 December: not on report day itself", due(noted(pk("2026-12-29")), "2026-12-31").length, 3);
eq("the note holds only that family", due(noted(pk("2026-12-29")), "2027-01-01").length, 3);

// ---- Missed test notes after a pause -------------------------------------------------------------
const chase = (a) => dueReminders(db({ students: [student("sam")], tests: [tests[1]] }), ms("2026-12-13"), null, undefined, a).map((r) => r.kind);
eq("a missed test is still chased", chase(access()), ["missed_test"]);
eq("not when a pause had closed the portal", chase(access({ pauses: () => spell })), []);

// ---- The report itself ----------------------------------------------------------------------------
const away = db({
  students: [student("sam")], tests,
  submissions: [paper("sam", "a", pk("2026-12-04"), 9)],
  attendanceDays: ["01", "02", "03", "04"].map((d) => day("sam", `2026-12-${d}`, "present")).concat(["07", "08", "09", "10", "11", "14", "15"].map((d) => day("sam", `2026-12-${d}`, "absent"))),
  assignments: [work("h1", pk("2026-12-09")), work("h2", pk("2026-12-16"))],
});
const plain = reportData(away, "sam", "2026-12");
eq("no pause: every miss is there", [plain.headline, plain.missed.length, plain.attendance.absent, plain.homework], ["Classes to catch up on".replace("Classes", "Classes and tests"), 1, 7, { set: 2, handed: 0, owed: ["Sheet h1", "Sheet h2"] }]);
const fair = reportData(away, "sam", "2026-12", "", null, null, spell);
eq("with the pause: only what was really theirs", [fair.headline, fair.set, fair.missed.length, fair.attendance.absent, fair.homework.owed], ["Good marks, a few classes missed", 1, 0, 2, ["Sheet h2"]]);
eq("with the pause: the days named are only real ones", fair.nextSteps.join(" ").includes("7 Dec"), false);
const quiet = reportData({ ...away, submissions: [], tests: [] }, "sam", "2026-12");
eq("nothing marked: homework leads what is next", quiet.nextSteps[0], "Homework: 0 of 2 handed in. Still to hand in: Sheet h1, Sheet h2");
const good = reportData({ ...away, submissions: [], tests: [], attendanceDays: [day("sam", "2026-12-03", "present")], assignmentSubmissions: ["h1", "h2"].map((assignmentId) => ({ id: assignmentId, assignmentId, studentId: "sam", fileUrls: [], submittedAt: pk("2026-12-08") })) }, "sam", "2026-12");
eq("nothing marked, all homework in", [good.headline, good.nextSteps[0]], ["In class, homework all handed in", "Homework: 2 of 2 handed in."]);
eq("an empty month never breaks", reportData(db({ students: [student("sam")] }), "sam", "2026-12").headline, "The month in short");

// ---- Awkward cases found on the second look ------------------------------------------------------
const joinedLate = db({ students: [student("sam", { createdAt: pk("2026-12-08") })], tests: [test("b", pk("2026-12-07"), pk("2026-12-10"))] });
eq("joined after a test opened: not told they missed it", reportData(joinedLate, "sam", "2026-12").missed.length, 0);
eq("joined after a test opened: no report made from it alone", due(joinedLate, "2027-01-02"), []);
const satIt = { ...joinedLate, submissions: [paper("sam", "b", pk("2026-12-09"), 7)] };
eq("joined after a test opened but sat it: it counts", [reportData(satIt, "sam", "2026-12").set, due(satIt, "2027-01-02").length], [1, 1]);
eq("a marked paper whose test was deleted is not a marked test", due(db({ students: [student("sam")], submissions: [paper("sam", "gone", pk("2026-12-09"), 7)] }), "2027-01-02"), []);
const twoMissed = reportData(db({ students: [student("sam")], tests: [{ ...tests[0], title: "Errors in the trial balance" }, { ...tests[1], title: "Control accounts" }] }), "sam", "2026-12");
eq("two missed tests: both named in full, capitals kept", twoMissed.nextSteps[0].startsWith("2 missed tests: Errors in the trial balance (5 Dec), Control accounts (10 Dec)."), true);
const bare = db({ students: [student("sam", { createdAt: "" })], submissions: [{ id: "x", testId: "a", studentId: "sam", status: "released", submittedAt: null, answers: [] }], tests, remindersSent: [{ id: "n", studentId: "sam", kind: "fee_note", ref: "", sentAt: "" }] });
eq("missing dates never break the list", due(bare, "2027-01-02").length, 1);
eq("a test handed in just after midnight on 1 January is January's", due(db({ students: [student("sam")], tests: [test("late", pk("2026-12-30"), pk("2027-01-02"))], submissions: [paper("sam", "late", pk("2027-01-01", "00:10"), 7)] }), "2027-01-03"), []);
eq("two fee notes: the later one decides", offered({ ...school, remindersSent: [log("fee_note", "a", pk("2026-12-29")), log("fee_note", "b", pk("2027-01-04"))] }), ["11", "12", "14"]);
eq("skipped by Hamza: stays gone", due({ ...school, remindersSent: [log("skip:report_due", "2026-12-01", pk("2027-01-01"))] }, "2027-01-02").length, 3);
eq("no students at all", due(db(), "2027-01-01"), []);

console.log(fail ? `${fail} failed, ${pass} passed` : `OK  ${pass} checks passed`);
process.exit(fail ? 1 : 0);
