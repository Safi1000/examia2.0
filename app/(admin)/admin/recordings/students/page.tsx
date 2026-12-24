"use client";

import { useCallback, useMemo } from "react";
import type { Student } from "@/types";
import { useDatabase } from "@/lib/data/store";
import { useNow } from "@/hooks/useNow";
import { archivedCohortIds } from "@/lib/data/selectors";
import { isTestAccount } from "@/lib/display-name";
import { PageHeader } from "@/components/admin/PageHeader";
import { StudentRecordings } from "@/components/admin/StudentRecordings";
import { inPersonIds } from "@/lib/in-person";
import { useRecordingRows, useTeacherAccess } from "@/lib/recordings";
import { subjectsAtLevel } from "@/lib/levels";
import { useAccess } from "@/lib/paused";
import { GROUP_DEFAULT } from "@/lib/recording-access";

/**
 * Student access: who gets live classes and recordings. Online and in-person
 * students in their own lists, a pair of switches each, and "Give recordings"
 * for the ones Hamza ticks.
 */
export default function StudentAccessPage() {
  const db = useDatabase();
  const nowMs = useNow();
  const { state, error, act, reload } = useTeacherAccess();
  const { rows, ready: rowsReady } = useRecordingRows(true);
  const leftIds = useAccess().left;
  // Current students only (not past cohorts, not those who left, not Hamza's test account).
  const students = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.students.filter((s) => !off.has(s.cohortId) && !leftIds[s.id] && !isTestAccount(s));
  }, [db, leftIds]);
  const inPerson = useMemo(() => inPersonIds(db), [db]);
  // The same rule the student's own Recordings page uses: their levels, and their subjects at each.
  const recordings = useCallback(
    (s: Student) => {
      const cohort = db.cohorts.find((c) => c.id === s.cohortId);
      const levels = s.classIds.length ? s.classIds : (cohort?.classIds ?? []);
      return rows.filter((r) => {
        if (!levels.includes(r.classId)) return false;
        const subjects = subjectsAtLevel(s, r.classId, cohort?.subjectIds);
        return !subjects.length || subjects.includes(r.subjectId);
      });
    },
    [db, rows],
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 *:max-w-4xl">
      <PageHeader title="Student access" back={{ href: "/admin/recordings", label: "Recordings" }} />
      {error && !state && (
        <p className="mb-6 text-base text-ink-2">
          Couldn&apos;t load the switches. <button type="button" className="font-semibold text-ink underline" onClick={() => void reload()}>Try again</button>
        </p>
      )}
      <StudentRecordings students={students} inPerson={inPerson} states={state?.students ?? {}} group={state?.group ?? GROUP_DEFAULT} nowMs={nowMs} ready={!!state?.ready} act={act} recordings={recordings} recordingsReady={!!rowsReady} />
    </div>
  );
}
