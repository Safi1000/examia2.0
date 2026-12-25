"use client";

import { useEffect, useMemo, useState } from "react";
import type { Student, Test } from "@/types";
import type { Database } from "@/lib/data/seed";
import { useDatabase } from "@/lib/data/store";
import { useAdminFilter } from "@/lib/admin-filter";
import { useNow } from "@/hooks/useNow";
import { archivedCohortIds, eligibleStudents, isArchivedTest } from "@/lib/data/selectors";
import { isTestAccount } from "@/lib/display-name";
import { isInPersonStudent } from "@/lib/in-person";
import { pausesOf, usePausedIds } from "@/lib/paused";
import { useStudentProfiles } from "@/lib/student-profiles";
import { useActivity } from "@/lib/activity-admin";
import { usePushDevices } from "@/lib/push-devices";
import { awayUntilMap } from "@/lib/reminders";
import { addDays, pkDate, slotKey, slotsForStudent, useClassLinks, useSchedule } from "@/lib/classes";
import { buildAttention, recordingReport, speakTo } from "@/lib/attention";
import { alertTotals, followAlerts, type AlertRow } from "@/lib/alert-results";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";

/** The last 8 days of phone alerts. Null while loading, or when they can't be read (then nothing is judged). */
function useAlertLog(db: Database): AlertRow[] | null {
  const [rows, setRows] = useState<AlertRow[] | null>(null);
  const demo = useMemo(() => (DEMO ? demoLog(db) : null), [db]);
  useEffect(() => {
    if (DEMO) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase().auth.getSession();
      const res = await fetch("/api/admin/alert-log", { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` }, cache: "no-store" });
      const j = (await res.json().catch(() => null)) as { rows?: Array<[string, string, string, string]> } | null;
      if (alive && res.ok && Array.isArray(j?.rows)) setRows(j.rows.map(([studentId, kind, ref, at]) => ({ studentId, kind, ref, at: Date.parse(at) })));
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return demo ?? rows;
}

/** Preview only: the alerts the last week's sample tests, homework and classes would have sent. */
function demoLog(db: Database): AlertRow[] {
  const now = Date.now();
  const out: AlertRow[] = [];
  const add = (studentId: string, kind: string, ref: string, at: number) => at <= now && now - at < 7 * 864e5 && out.push({ studentId, kind, ref, at });
  for (const t of db.tests) if (t.status !== "draft") for (const s of eligibleStudents(db, t)) add(s.id, "tests", `close:${t.id}`, +new Date(t.closesAt) - 2 * 36e5);
  for (const a of db.assignments) for (const s of db.students) if (s.cohortId === a.cohortId && (!a.subjectId || s.subjectIds.includes(a.subjectId))) add(s.id, "assignments", `due:${a.id}`, +new Date(a.dueAt) - 6 * 36e5);
  const today = pkDate(now);
  for (let back = 6; back >= 0; back--)
    db.students.forEach((s, i) =>
      slotsForStudent(db, s, addDays(today, -back)).forEach((sl, k) => {
        if ((i + back + k) % 3 === 0) add(s.id, "classes", `start:${slotKey(sl)}`, sl.startMs + 9e4);
        if ((i + back + k) % 4 === 0) add(s.id, "recordings", `missed:${slotKey(sl)}`, sl.endMs + 20 * 36e5);
      }),
    );
  return out;
}

/**
 * Hamza only: who to speak to, worked out once and the same way wherever it is
 * shown (Today, Students, Analytics, Activity). Those pages used to each count
 * for themselves and name different students at the same minute.
 */
export function useAttention() {
  const db = useDatabase();
  const { cohortId } = useAdminFilter();
  const nowMs = useNow();
  const todayPk = pkDate(nowMs);
  const profiles = useStudentProfiles();
  const profilesReady = Object.keys(profiles).length > 0;
  // Joins go back three weeks: absences are counted per subject, and a run of misses can be longer than a week.
  const { links, joins, ready, joinsOk } = useClassLinks(addDays(todayPk, -21), todayPk, true, false);
  const activity = useActivity(addDays(todayPk, -14), db);
  const log = useAlertLog(db);
  const schedule = useSchedule(); // re-render when the timetable loads or changes
  const pausedIds = usePausedIds();
  const pushOn = usePushDevices(db.students.map((s) => s.id));
  // "Checked" is saved with the reminder log, so it holds on the laptop and
  // the tablet alike (older ticks made on this device still count).
  const [localChecked] = useState<Record<string, number>>(() => {
    try {
      return typeof window === "undefined" ? {} : (JSON.parse(localStorage.getItem("ht_checked") ?? "{}") as Record<string, number>);
    } catch {
      return {};
    }
  });
  const checked = useMemo(() => {
    const m: Record<string, number> = { ...localChecked };
    // A parent message sent (or marked done) from "Tell parents" counts as checked here too, so the two lists never offer the same message.
    const told = new Set(["checked", "absent_streak", "missed_test", "low_score"]);
    for (const r of db.remindersSent) if (told.has(r.kind)) m[r.studentId] = Math.max(m[r.studentId] ?? 0, +new Date(r.sentAt));
    return m;
  }, [db.remindersSent, localChecked]);

  // The heavy sums follow the clock in 5-minute steps, not every 30 s tick.
  const tick = Math.floor(nowMs / 300_000) * 300_000;
  const out = useMemo(() => {
    const off = archivedCohortIds(db);
    const testInScope = (t: Test) => !isArchivedTest(db, t, off) && (cohortId === null || t.cohortId === null || t.cohortId === cohortId);
    const students = db.students.filter(
      (s: Student) => !off.has(s.cohortId) && !isTestAccount(s) && !pausedIds.has(s.id) && (cohortId === null || s.cohortId === cohortId) && !isInPersonStudent(db, s),
    );
    const recordings = recordingReport(db, { links, joins, profiles, students, from: addDays(todayPk, -7), to: todayPk, nowMs: tick });
    // Hamza's rules (2026-11-09) still hold: grade targets never put a student here.
    const attention = buildAttention(db, {
      students,
      tests: db.tests.filter((t) => t.status !== "draft" && testInScope(t)),
      nowMs: tick,
      checked,
      profiles,
      profilesReady,
      activity: activity.data,
      recordings: ready ? recordings : [],
      joins,
      awayUntil: awayUntilMap(db),
      joinsOk,
      pausesOf,
    });
    const things = log
      ? followAlerts(db, log, { students: new Set(students.map((s) => s.id)), joins, joinsOk, profiles, profilesReady, lastHere: new Map(attention.all.map((r) => [r.student.id, r.lastHere])), nowMs: tick })
      : [];
    return { students, attention, speak: speakTo(attention, things), totals: alertTotals(things, tick) };
    // The timetable is read inside (liveSlotsOn), so a change to it counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, cohortId, tick, checked, profiles, profilesReady, links, joins, ready, joinsOk, todayPk, activity.data, pausedIds, log, schedule]);

  return {
    ...out,
    joins,
    joinsOk,
    profiles,
    pushOn,
    /** Focus time, activity, recordings or alerts still loading: a few names may still change. */
    loading: !profilesReady || ready === null || (activity.data === null && !activity.error),
  };
}
export type Attention = ReturnType<typeof useAttention>;
