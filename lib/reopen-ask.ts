import type { Activity } from "@/types";
import { displayName } from "@/lib/display-name";

/**
 * "Zoya asked to sit Class Test #4 again". The ask itself goes to Hamza on
 * WhatsApp; this leaves a line in the portal too, so it shows under the bell
 * until the test is opened again.
 *
 * Students may only write a few kinds of row (activities_insert), so the ask
 * uses "test_started" and is told apart by its link. Anything that reads
 * test_started as a real start must leave these out.
 */
const MARK = "#asked-again";

export const isReopenAsk = (a: Pick<Activity, "type" | "link">) => a.type === "test_started" && !!a.link?.endsWith(MARK);

/** The row to log when a student taps "Ask me to reopen it". */
export function reopenAsk(test: { id: string; title: string }, student: { id: string; username: string }) {
  const name = displayName(student.username) || student.username;
  const title = `${name} asked to sit ${test.title} again`;
  return { type: "test_started" as const, title: title.length > 200 ? `${title.slice(0, 199)}…` : title, studentId: student.id, testId: test.id, link: `/admin/tests/${test.id}${MARK}` };
}
