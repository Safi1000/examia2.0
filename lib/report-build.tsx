"use client";

import type { Database } from "@/lib/data/seed";
import { studentById } from "@/lib/data/selectors";
import { reportData } from "@/lib/report-data";
import type { TopicalIndex } from "@/lib/syllabus-progress";
import { reportReading } from "@/lib/report-reading";
import { pausesKnown, pausesOf } from "@/lib/paused";

/**
 * Builds a student's monthly report PDF.
 *
 * Shared by the student page and the batch "send monthly reports" run, so both
 * produce exactly the same document. `@react-pdf` (a 1.4 MB chunk) and the
 * document itself are imported on demand — importing them at module scope would
 * put the whole renderer back into every page that merely links here.
 */

export interface BuiltReport {
  blob: Blob;
  fileName: string;
  /** The month it covers, as YYYY-MM ("" for all-time). */
  month: string;
}

export async function buildStudentReport(
  db: Database,
  studentId: string,
  month: string,
  teacherNote = "",
): Promise<BuiltReport | null> {
  const student = studentById(db, studentId);
  if (!student) return null;

  const [{ pdf }, { ReportDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/admin/ReportDocument"),
  ]);

  // Topical past paper counts for the study plan; the report still builds without them.
  const topical = await fetch("/api/topical-index")
    .then((r) => (r.ok ? (r.json() as Promise<TopicalIndex>) : null))
    .catch(() => null);
  // Notes read and quick checks; the report still builds without them.
  const reading = await reportReading(db, studentId).catch(() => null);
  // The pause dates it does need: without them a parent could be told about tests the portal had closed.
  if (!(await pausesKnown())) throw new Error("Couldn't check for pauses, so the report wasn't made. Check your internet and try again.");
  const data = reportData(db, studentId, month, teacherNote, topical, reading, pausesOf(studentId));
  if (!data) return null;
  const blob = await pdf(<ReportDocument data={data} />).toBlob();

  const safeName = student.username.replace(/[^a-z0-9]/gi, "-").toLowerCase();
  return { blob, fileName: `report-${safeName}-${month || "all"}.pdf`, month };
}
