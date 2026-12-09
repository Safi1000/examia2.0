"use client";

import { useMemo } from "react";
import { useDatabase } from "@/lib/data/store";
import { useNow } from "@/hooks/useNow";
import { archivedCohortIds } from "@/lib/data/selectors";
import { isTestAccount } from "@/lib/display-name";
import { PageHeader } from "@/components/admin/PageHeader";
import { StudentRecordings } from "@/components/admin/StudentRecordings";
import { inPersonIds } from "@/lib/in-person";
import { useTeacherAccess } from "@/lib/recordings";
import { GROUP_DEFAULT } from "@/lib/recording-access";

/**
 * Student access: who gets live classes and recordings. Two big switches for
 * every in-person student at once, and a pair of small ones per student.
 */
export default function StudentAccessPage() {
  const db = useDatabase();
  const nowMs = useNow();
  const { state, error, act, reload } = useTeacherAccess();
  // Current students only (not past cohorts, not Hamza's test account).
  const students = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.students.filter((s) => !off.has(s.cohortId) && !isTestAccount(s));
  }, [db]);
  const inPerson = useMemo(() => inPersonIds(db), [db]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 *:max-w-4xl">
      <PageHeader title="Student access" back={{ href: "/admin/recordings", label: "Recordings" }} />
      {error && !state && (
        <p className="mb-6 text-base text-ink-2">
          Couldn&apos;t load the switches. <button type="button" className="font-semibold text-ink underline" onClick={() => void reload()}>Try again</button>
        </p>
      )}
      <StudentRecordings students={students} inPerson={inPerson} states={state?.students ?? {}} group={state?.group ?? GROUP_DEFAULT} nowMs={nowMs} ready={!!state?.ready} act={act} />
    </div>
  );
}
