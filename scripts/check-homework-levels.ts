/**
 * Checks that homework follows the subjects a student takes at each level
 * (lib/data/selectors.ts, lib/homework.ts). Run from site/:
 *   JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-homework-levels.ts < /dev/null
 */
import { assignmentsForStudent, homeworkSetFor } from "@/lib/data/selectors";
import { classPicks, owedFor } from "@/lib/homework";
import type { Database } from "@/lib/data/seed";

const student = (id: string, classIds: string[], subjectIds: string[], levelSubjects?: Record<string, string[]>) =>
  ({ id, username: id, cohortId: "co", createdAt: "2026-09-01T00:00:00Z", classIds, subjectIds, levelSubjects });
const students = [
  student("A2 Bus with AS Eco", ["A2", "AS"], ["Bus", "Eco"], { A2: ["Bus"], AS: ["Eco"] }),
  student("A2 Acc Eco with AS Eco", ["A2", "AS"], ["Acc", "Eco"], { A2: ["Acc", "Eco"], AS: ["Eco"] }),
  student("A2 Bus with AS Acc Bus", ["A2", "AS"], ["Bus", "Acc"], { A2: ["Bus"], AS: ["Acc", "Bus"] }),
  student("AS all three", ["AS"], ["Acc", "Bus", "Eco"]),
  student("Two levels, no choice saved", ["A2", "AS"], ["Bus"]),
];
const packs = ["IG Bus", "IG Eco", "AS Acc", "AS Bus", "AS Eco", "A2 Acc", "A2 Bus", "A2 Eco"];
const assignments = packs.map((p) => ({ id: p, title: p, attachments: [], dueAt: "2027-01-01T18:59:00Z", cohortId: "co", classId: p.split(" ")[0], subjectId: p.split(" ")[1], createdAt: "2026-12-24T09:00:00Z" }));
const base = {
  students, assignments, assignmentSubmissions: [] as unknown[], activities: [], tests: [], submissions: [],
  cohorts: [{ id: "co", name: "co", active: true, classIds: [], subjectIds: [] }],
  classes: ["IG", "AS", "A2"].map((id) => ({ id, name: id })), subjects: ["Acc", "Bus", "Eco"].map((id) => ({ id, name: id })),
};
const db = base as unknown as Database;
let bad = 0;
const is = (name: string, got: string, want: string) => {
  if (got !== want) bad++;
  console.log(got === want ? "ok  " : "BAD ", name, "|", got, got === want ? "" : `(wanted ${want})`);
};
const want = ["AS Eco, A2 Bus", "AS Eco, A2 Acc, A2 Eco", "AS Acc, AS Bus, A2 Bus", "AS Acc, AS Bus, AS Eco", "AS Bus, A2 Bus"];
db.students.forEach((s, i) => {
  is(`${s.id}: their Homework page`, assignmentsForStudent(db, s).map((a) => a.id).join(", "), want[i]);
  is(`${s.id}: the teacher pages`, db.assignments.filter((a) => homeworkSetFor(db, s, a)).map((a) => a.id).join(", "), want[i]);
  is(`${s.id}: still to hand in`, db.assignments.filter((a) => owedFor(db, a).some((x) => x.id === s.id)).map((a) => a.id).join(", "), want[i]);
});
is("A2 Acc class size", String(classPicks(db).find((p) => p.key === "co|A2|Acc")?.students), "1");
// Work already handed in never disappears from the student's page.
const handed = { ...base, assignmentSubmissions: [{ id: "x", assignmentId: "A2 Acc", studentId: students[2].id, fileUrls: ["u"], submittedAt: "2026-12-25T00:00:00Z" }] } as unknown as Database;
is("handed in earlier: kept", assignmentsForStudent(handed, handed.students[2]).map((a) => a.id).join(", "), "AS Acc, AS Bus, A2 Acc, A2 Bus");
console.log(bad ? `${bad} BAD` : "All good.");
if (bad) process.exit(1);
