import type { SupabaseClient } from "@supabase/supabase-js";
import { isInPerson, normalCloser, readAccess } from "@/lib/recordings-server";
import { openUntil, splitKey, studentView, viewOf } from "@/lib/recording-access";
import { missedFor } from "@/lib/missed-class-server";
import { RECORDING_HOURS } from "@/lib/timetable";
import type { StudentCaller } from "@/lib/student-caller";

/** Shape of a class key: "2026-12-24|<level>|<subject>". */
export const isClassKey = (key: unknown): key is string => typeof key === "string" && /^\d{4}-\d{2}-\d{2}\|[\w-]+\|[\w-]+$/.test(key);

/** Is this level and subject one of theirs? The same rule as their list. */
async function takes(sb: SupabaseClient, me: StudentCaller, classId: string, subjectId: string): Promise<boolean> {
  if (!me.classIds.has(classId)) return false;
  let subjects: string[] = me.levels[classId] ?? [];
  if (!subjects.length) {
    const own = await sb.from("student_subjects").select("subject_id").eq("student_id", me.id);
    if (own.error) throw new Error(own.error.message);
    subjects = (own.data ?? []).map((r) => r.subject_id as string);
  }
  if (!subjects.length && me.cohortId) {
    const cs = await sb.from("cohort_subjects").select("subject_id").eq("cohort_id", me.cohortId);
    if (cs.error) throw new Error(cs.error.message);
    subjects = (cs.data ?? []).map((r) => r.subject_id as string);
  }
  return !subjects.length || subjects.includes(subjectId);
}

/**
 * Until when a recording is open to one student (0: it isn't): their own levels
 * and subjects, and the same closing rules as their list. Asked before any
 * address or detail of a class is given out.
 */
export async function openToStudent(sb: SupabaseClient, me: StudentCaller, key: string, now: number): Promise<number> {
  const { date, classId, subjectId } = splitKey(key);
  if (!(await takes(sb, me, classId, subjectId))) return 0;
  const [a, normal, inPerson] = await Promise.all([readAccess(sb), normalCloser(sb, now), isInPerson(sb, me.id)]);
  const view = { ...viewOf(a, now), ...studentView(a, me.id, now, inPerson) };
  // Its own 48 hours, unless the class ended before they joined.
  const own = normal(key);
  const theirs = own && own - RECORDING_HOURS * 3_600_000 >= Date.parse(me.createdAt) ? own : 0;
  let until = openUntil(key, date, theirs, view, now);
  if (until <= now && !inPerson && !view.off) {
    // A class they missed stays open to them for a week.
    const missed = await missedFor(sb, { id: me.id, cohortId: me.cohortId, createdAt: me.createdAt, levels: me.levels, classIds: me.classIds }, a, now);
    until = Math.max(until, missed[key] ?? 0);
  }
  return until > now ? until : 0;
}
