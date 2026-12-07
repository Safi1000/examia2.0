"use client";

import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import type { Database } from "@/lib/data/seed";
import { TRACKING_SINCE, type StudentActivity } from "@/lib/activity";
import { demoActivity } from "@/lib/activity-admin";
import { demoProfiles } from "@/lib/student-profiles";
import type { Profile } from "@/lib/profile";
import type { ReportReading } from "@/lib/report-data";

/**
 * For the monthly report: what this student read (pages and time per note,
 * since tracking began) and their quick check scores. Null when it can't be
 * read; the report is then made without the notes line.
 */
export async function reportReading(db: Database, studentId: string): Promise<ReportReading | null> {
  if (DEMO) {
    const a = demoActivity(db, TRACKING_SINCE, studentId)[studentId];
    return { notes: a?.notes ?? {}, quiz: demoProfiles(db)[studentId]?.noteQuiz ?? {} };
  }
  const { data } = await supabase().auth.getSession();
  const headers = { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
  const [act, prof] = await Promise.all([
    fetch(`/api/activity?${new URLSearchParams({ from: TRACKING_SINCE, student: studentId })}`, { headers }).then((r) => (r.ok ? (r.json() as Promise<{ students: Record<string, StudentActivity> }>) : null)),
    fetch("/api/admin/profiles", { headers }).then((r) => (r.ok ? (r.json() as Promise<Record<string, Profile>>) : null)),
  ]);
  if (!act) return null;
  return { notes: act.students?.[studentId]?.notes ?? {}, quiz: prof?.[studentId]?.noteQuiz ?? {} };
}
