import type { SupabaseClient } from "@supabase/supabase-js";
import { RECORDING_HOURS, liveSlotsOn, setSchedule, slotKey, type DaySlot } from "@/lib/timetable";
import { loadSchedule } from "@/lib/schedule-server";
import { missedCloses, missedDates, missedOf, wasMissed } from "@/lib/missed-class";
import type { AccessFile } from "@/lib/recording-access";
import type { LevelSubjects } from "@/lib/levels";

const HOUR = 3_600_000;
/** The closing job runs every 15 minutes: for this long after the 48 hours, a recording it hasn't reached yet still counts as open. */
const HANDOVER_MS = HOUR;

/**
 * Whether a missed class's recording really is open in Drive until its week is
 * up: still in its own 48 hours, or held by the closing job (shared[key].until).
 * Closed by hand beats both.
 */
export function heldForMissed(a: Pick<AccessFile, "overrides" | "shared">, slot: Pick<DaySlot, "date" | "classId" | "subjectId" | "endMs">, now: number): boolean {
  const key = slotKey(slot);
  if (a.overrides[key] === 0) return false;
  return now < slot.endMs + RECORDING_HOURS * HOUR + HANDOVER_MS || (a.shared[key]?.until ?? 0) > now;
}

/**
 * One student's missed classes that are still open to them: key and closing
 * time. Reads only that student's own rows. Throws when a read fails, so a
 * blip is never taken for "missed everything".
 */
export async function missedFor(
  sb: SupabaseClient,
  st: { id: string; cohortId: string | null; createdAt: string; levels: LevelSubjects; classIds: ReadonlySet<string> },
  a: AccessFile,
  now: number,
): Promise<Record<string, number>> {
  const from = missedDates(now)[0];
  setSchedule(await loadSchedule(sb));
  const [cls, subj, own, joins, marks] = await Promise.all([
    sb.from("classes").select("id,name"),
    sb.from("subjects").select("id,name"),
    sb.from("student_subjects").select("subject_id").eq("student_id", st.id),
    sb.from("class_joins").select("on_date,class_id,subject_id").eq("student_id", st.id).gte("on_date", from),
    sb.from("attendance_days").select("on_date,class_id,status").eq("student_id", st.id).gte("on_date", from).neq("status", "absent"),
  ]);
  for (const r of [cls, subj, own, joins, marks]) if (r.error) throw new Error(r.error.message);
  let subjects = (own.data ?? []).map((r) => r.subject_id as string);
  if (!subjects.length && st.cohortId) {
    const cs = await sb.from("cohort_subjects").select("subject_id").eq("cohort_id", st.cohortId);
    if (cs.error) throw new Error(cs.error.message);
    subjects = (cs.data ?? []).map((r) => r.subject_id as string);
  }
  const db = {
    classes: (cls.data ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: "" })),
    subjects: (subj.data ?? []).map((s) => ({ id: s.id as string, name: s.name as string, createdAt: "" })),
  };
  const takes = (classId: string, subjectId: string) => {
    if (!st.classIds.has(classId)) return false;
    const atLevel = st.levels[classId]?.length ? st.levels[classId] : subjects;
    return !atLevel.length || atLevel.includes(subjectId);
  };
  const missed = missedOf(
    missedDates(now).flatMap((d) => liveSlotsOn(db, d)).filter((s) => takes(s.classId, s.subjectId)),
    {
      joined: new Set((joins.data ?? []).map((j) => slotKey({ date: j.on_date as string, classId: j.class_id as string, subjectId: j.subject_id as string }))),
      present: new Set((marks.data ?? []).map((m) => `${(m.class_id as string | null) ?? ""}|${m.on_date as string}`)),
      since: +new Date(st.createdAt),
    },
    now,
  );
  return Object.fromEntries(missed.filter((s) => heldForMissed(a, s, now)).map((s) => [slotKey(s), missedCloses(s.endMs)]));
}

/** Did anyone in this class miss it? For the closing job: `roll` is everyone the class counts (online students only). */
export async function anyoneMissed(sb: SupabaseClient, slot: Pick<DaySlot, "date" | "classId" | "subjectId">, roll: string[]): Promise<boolean> {
  if (!roll.length) return false;
  const [joins, marks] = await Promise.all([
    sb.from("class_joins").select("student_id,on_date,class_id,subject_id").eq("on_date", slot.date).eq("class_id", slot.classId),
    sb.from("attendance_days").select("student_id,on_date,class_id").eq("on_date", slot.date).neq("status", "absent"),
  ]);
  if (joins.error || marks.error) throw new Error(joins.error?.message ?? marks.error?.message);
  return roll.some((id) =>
    wasMissed(slot, {
      joined: new Set((joins.data ?? []).filter((j) => j.student_id === id).map((j) => `${j.on_date}|${j.class_id}|${j.subject_id}`)),
      present: new Set((marks.data ?? []).filter((m) => m.student_id === id).map((m) => `${m.class_id ?? ""}|${m.on_date}`)),
    }),
  );
}
