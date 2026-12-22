import type { Assignment, Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { archivedCohortIds, startedMs, studentById } from "@/lib/data/selectors";
import { isTestAccount } from "@/lib/display-name";
import { LEVEL_LABEL, levelOf, nextClassStart } from "@/lib/timetable";

/** A class later today is too soon for homework set now: the deadline is the lesson after it. */
export const SOON_MS = 12 * 3_600_000;

/** Who a homework was set for (its cohort, and level/subject when set) and hasn't handed in. */
export function owedFor(db: Database, a: Assignment, off = archivedCohortIds(db)): Student[] {
  const handed = new Set(db.assignmentSubmissions.filter((s) => s.assignmentId === a.id).map((r) => r.studentId));
  return db.students.filter(
    (s) =>
      !off.has(s.cohortId) &&
      // Hamza's own test account never shows as owing homework.
      !isTestAccount(s) &&
      a.cohortId === s.cohortId &&
      // Joined after the deadline: this homework was never theirs to hand in.
      startedMs(db, s, a.classId, a.subjectId) < +new Date(a.dueAt) &&
      (!a.classId || s.classIds.includes(a.classId)) &&
      (!a.subjectId || s.subjectIds.includes(a.subjectId)) &&
      !handed.has(s.id),
  );
}

/** Hand-ins on a homework still waiting for a reply, oldest first. */
export const toReply = (db: Database, id: string) =>
  db.assignmentSubmissions.filter((x) => x.assignmentId === id && !x.feedback && !isTestAccount(studentById(db, x.studentId))).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

/** Not finished: someone is waiting for a reply, or it is still open. */
export const isPending = (db: Database, a: Assignment, nowMs: number) => +new Date(a.dueAt) > nowMs || toReply(db, a.id).length > 0;

export type ClassPick = { key: string; label: string; cohortId: string; classId: string; subjectId: string; students: number };

/** Every class that has students in it: "AS Economics", "IGCSE Accounting". */
export function classPicks(db: Database, cohortId: string | null = null): ClassPick[] {
  const cohorts = db.cohorts.filter((c) => c.active && (!cohortId || c.id === cohortId));
  return cohorts.flatMap((co) =>
    db.classes.flatMap((c) =>
      db.subjects.flatMap((s) => {
        const students = db.students.filter((x) => !isTestAccount(x) && x.cohortId === co.id && x.classIds.includes(c.id) && x.subjectIds.includes(s.id)).length;
        const level = levelOf(c);
        const label = `${level ? LEVEL_LABEL[level] : c.name} ${s.name.replace(/ Studies$/, "")}${cohorts.length > 1 ? `, ${co.name}` : ""}`;
        return students ? [{ key: `${co.id}|${c.id}|${s.id}`, label, cohortId: co.id, classId: c.id, subjectId: s.id, students }] : [];
      }),
    ),
  );
}

/** Due at that class's next lesson, or a week away at 11:59 PM when it has none coming up. */
export function dueNextLesson(db: Database, p: ClassPick, nowMs: number): string {
  const next = nextClassStart(db, p.classId, p.subjectId, nowMs + SOON_MS);
  if (next) return new Date(next).toISOString();
  const day = new Date(nowMs + 7 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  return new Date(`${day}T23:59:00+05:00`).toISOString();
}
