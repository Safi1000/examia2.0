/**
 * The Accounting crash course: its dates, and what the page says on each side of
 * them. All times were given by Hamza (28 and 31 Dec 2026), Pakistan time.
 *
 *   free class     Saturday 16 January 2027, 3:00 PM
 *   first class    Monday 18 January 2027, then Monday to Friday, 6:20 to 7:00 PM
 *   test           every Saturday, marked by Hamza
 */

/** Sent to Meta with ViewContent and Lead, so this course can be told apart from the rest of the site. */
export const CRASH_COURSE = {
  content_name: "IGCSE and O Level Accounting crash course",
  content_category: "Accounting",
} as const;

/** True for the crash course page: the pixel loads at once there and says which course was opened. */
export const CRASH_PATH = "/crash-course/";

/** Pakistan is 5 hours ahead of UTC all year, and so are the gaps to the Gulf: no clock changes in any of them. */
const FREE_CLASS_OVER = Date.UTC(2027, 0, 16, 11, 0); // 4:00 PM in Pakistan
const COURSE_BEGINS = Date.UTC(2027, 0, 18, 13, 20); // 6:20 PM in Pakistan

export type CrashStage = "before" | "between" | "running";

export function crashStage(now: Date): CrashStage {
  const t = now.getTime();
  if (t < FREE_CLASS_OVER) return "before";
  return t < COURSE_BEGINS ? "between" : "running";
}

export const FREE_CLASS_TIMES = [
  { place: "Pakistan", time: "3:00 PM" },
  { place: "UAE", time: "2:00 PM" },
  { place: "Saudi, Qatar", time: "1:00 PM" },
];

export const CLASS_TIMES = [
  { place: "Pakistan", time: "6:20 PM" },
  { place: "UAE", time: "5:20 PM" },
  { place: "Saudi, Qatar", time: "4:20 PM" },
];
