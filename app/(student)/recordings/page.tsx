"use client";

import { ClassesView } from "@/components/student/ClassesView";

/**
 * Recordings on a page of their own (Dec 2026: students could not find them
 * under the timetable). The same list as on Classes, from the same code.
 */
export default function RecordingsPage() {
  return <ClassesView only="recordings" />;
}
