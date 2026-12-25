import { addDays, pkDate, slotKey, type DaySlot } from "@/lib/timetable";

/**
 * A class a student missed, and how long they get to catch up. Everyone has
 * 48 hours for a recording (RECORDING_HOURS). Whoever missed the class has
 * MISSED_DAYS from the end of it, for that class only (Hamza, 25 Dec 2026: 152
 * of 709 class places were lost completely, neither joined nor watched).
 *
 * Missed is the same rule as lib/subject-attendance.ts: no Join for this
 * class. No Join at all at that level that day, but present or late in the
 * register, means Hamza marked them by hand: they were there.
 * In-person students never Join, so callers leave them out.
 *
 * Pure: Home, the student's recordings route, the reminder and the closing
 * job all use this one.
 */
export const MISSED_DAYS = 7;
export const missedCloses = (endMs: number) => endMs + MISSED_DAYS * 86_400_000;

/** The Pakistan dates a missed class can still be open from, oldest first. */
export const missedDates = (now: number) => Array.from({ length: MISSED_DAYS + 1 }, (_, i) => addDays(pkDate(now), i - MISSED_DAYS));

export interface Presence {
  /** This student's Joins: "date|class|subject". */
  joined: ReadonlySet<string>;
  /** Present or late in the register: "class|date" ("|date" for a whole-school mark). */
  present: ReadonlySet<string>;
}

export function wasMissed(slot: Pick<DaySlot, "date" | "classId" | "subjectId">, p: Presence): boolean {
  if (p.joined.has(slotKey(slot))) return false;
  // Came to another subject at that level that day: this one was missed.
  for (const k of p.joined) if (k.startsWith(`${slot.date}|${slot.classId}|`)) return true;
  return !p.present.has(`${slot.classId}|${slot.date}`) && !p.present.has(`|${slot.date}`);
}

/**
 * Which of a student's own classes (`slots`) they missed and can still catch
 * up on, newest first. `since`: when they were added to the portal; a class
 * from before that was never theirs to miss.
 */
export function missedOf(slots: DaySlot[], who: Presence & { since: number }, now: number): DaySlot[] {
  return slots
    .filter((s) => s.endMs <= now && missedCloses(s.endMs) > now && s.startMs >= who.since && wasMissed(s, who))
    .sort((a, b) => b.endMs - a.endMs);
}
