import type { Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { joinedMs } from "@/lib/data/selectors";
import { STUDENT_LEVEL_LABEL, RECORDING_HOURS, addDays, levelOf, pkDate, slotKey, slotsForStudent, type useClassLinks } from "@/lib/classes";
import { anythingOpen, type RecordingRow, type useStudentAccess } from "@/lib/recordings";
import { openUntil } from "@/lib/recording-access";
import { missedDates } from "@/lib/missed-class";
import { subjectsAtLevel } from "@/lib/levels";

/*
 * Which recordings a student can open. Kept apart from the Classes page on
 * purpose: Home and the alerts bell need these answers on every page, and
 * importing them from the page used to bring the whole class player with them.
 */

export type RecordingItem = RecordingRow & { closesAt: number; subject: string; level: string; endMs: number };

type ClassLinks = ReturnType<typeof useClassLinks>["links"];
type Access = ReturnType<typeof useStudentAccess>;

/**
 * Every recording this student can open now, newest first, from two sources:
 * the last few days' classes (each open 48 hours after it ends) and older
 * classes Hamza has opened (a catch-up window, or one recording). Shared by
 * Classes, the Recordings page and Home's Recordings row, so they always agree.
 */
export function openRecordings(db: Database, student: Student | null, links: ClassLinks, access: Access, olderRows: RecordingRow[], nowMs: number): RecordingItem[] {
  if (!student || access.off) return [];
  const today = pkDate(nowMs);
  // A class they missed stays open to them for a week, so its day still has to be known here.
  const missed = new Set(access.missed ?? []);
  const from = missed.size ? missedDates(nowMs)[0] : addDays(today, -3);
  const olderOpen = anythingOpen(access, nowMs);
  // Each of my classes, and when it ended (its recording closes 48 hours later).
  const ended = new Map<string, number>();
  for (let d = from; d <= today; d = addDays(d, 1))
    for (const s of slotsForStudent(db, student, d)) {
      // Only classes from after they joined.
      if (s.endMs < joinedMs(student)) continue;
      ended.set(slotKey(s), s.endMs);
    }
  const describe = (classId: string, subjectId: string) => describeClass(db, classId, subjectId);
  const out = new Map<string, RecordingItem>();
  for (const l of links) {
    const key = slotKey(l);
    if (!l.recordingUrl || !ended.has(key)) continue;
    const endMs = ended.get(key)!;
    const closesAt = openUntil(key, l.date, endMs + RECORDING_HOURS * 3_600_000, access, nowMs);
    if (closesAt > nowMs) out.set(key, { key, date: l.date, classId: l.classId, subjectId: l.subjectId, url: l.recordingUrl, closesAt, endMs, ...describe(l.classId, l.subjectId) });
  }
  if (olderOpen) {
    // Older recordings: my own levels and subjects only.
    const mine = isMine(db, student);
    for (const r of olderRows) {
      if (out.has(r.key) || r.date > today || !mine(r.classId, r.subjectId)) continue;
      const closesAt = openUntil(r.key, r.date, 0, access, nowMs);
      // endMs 0 marks a catch-up Hamza opened; a missed class is one of the recent ones.
      if (closesAt > nowMs) out.set(r.key, { ...r, closesAt, endMs: missed.has(r.key) ? (ended.get(r.key) ?? 0) : 0, ...describe(r.classId, r.subjectId) });
    }
  }
  // Newest first: by date, then the later class that day, then by subject.
  return [...out.values()].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.endMs - a.endMs || a.subject.localeCompare(b.subject)));
}

export const describeClass = (db: Database, classId: string, subjectId: string) => {
  const cls = db.classes.find((c) => c.id === classId);
  const lvl = cls ? levelOf(cls) : null;
  return { subject: db.subjects.find((s) => s.id === subjectId)?.name ?? "Class", level: lvl ? STUDENT_LEVEL_LABEL[lvl] : (cls?.name ?? "") };
};

/** Is this level and subject one of mine? */
export function isMine(db: Database, student: Student) {
  const cohort = db.cohorts.find((c) => c.id === student.cohortId);
  const classes = student.classIds.length ? student.classIds : (cohort?.classIds ?? []);
  return (classId: string, subjectId: string) => {
    if (!classes.includes(classId)) return false;
    const subjects = subjectsAtLevel(student, classId, cohort?.subjectIds);
    return !subjects.length || subjects.includes(subjectId);
  };
}

/**
 * My classes that ended in the last 3 hours with no recording yet: Meet takes
 * 30 to 60 minutes to save one, so say it is coming rather than show nothing.
 */
export function pendingRecordings(db: Database, student: Student, links: ClassLinks, nowMs: number) {
  return slotsForStudent(db, student, pkDate(nowMs))
    .filter((s) => nowMs >= s.endMs && nowMs < s.endMs + 3 * 3_600_000)
    .filter((s) => !links.some((l) => slotKey(l) === slotKey(s) && l.recordingUrl))
    .reverse();
}
