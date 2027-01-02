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

/** Paid visits land under here, so the pixel loads at once (components/MetaPixel.tsx). */
export const CRASH_PATH = "/crash-course/";
/** The page that sells the course: opening it is the "course view" Meta hears about. */
export const CRASH_PAGE = "/crash-course/igcse-accounting";
/** Everything a lead needs to know about the free class. Meta's own lead form ends here too. */
export const DETAILS_PAGE = "/crash-course/free-class";

/** Pakistan is 5 hours ahead of UTC all year, and so are the gaps to the Gulf: no clock changes in any of them. */
export const FREE_CLASS_AT = Date.UTC(2027, 0, 16, 10, 0); // 3:00 PM in Pakistan
const FREE_CLASS_OVER = Date.UTC(2027, 0, 16, 11, 0); // 4:00 PM in Pakistan
const COURSE_BEGINS = Date.UTC(2027, 0, 18, 13, 20); // 6:20 PM in Pakistan

export type CrashStage = "before" | "between" | "running";

export function crashStage(now: Date): CrashStage {
  const t = now.getTime();
  if (t < FREE_CLASS_OVER) return "before";
  return t < COURSE_BEGINS ? "between" : "running";
}

/** "Free class in 14 days", counted in Pakistan's days. */
export function untilFreeClass(now: Date): string {
  const day = (t: number) => Math.floor((t + 5 * 3_600_000) / 86_400_000);
  const n = day(FREE_CLASS_AT) - day(now.getTime());
  return n <= 0 ? "Free class today, 3 PM" : n === 1 ? "Free class tomorrow" : `Free class in ${n} days`;
}

/**
 * What the WhatsApp button types for them. The class details go in their own message,
 * so the day and time sit in their chat even before I reply. {time} is filled in on
 * their phone (components/landing/CrashCourse.tsx), with their own clock added.
 * After the free class I send its recording instead (Hamza's saved reply, 28 Dec 2026).
 */
export const ASK_FREE_CLASS =
  "Hi, please send me the link for the free Accounting class.\n\nSaturday 16 January, {time}\nDetails: hamzateaches.com/crash-course/free-class";
export const ASK_RECORDING = "Hi, please send me the recording of your free Accounting class. I'm interested in the IGCSE / O Level crash course.";

/** What we do in the free class (research/igcse-launch/open-class-8-jan/Class plan.md). */
export const FREE_CLASS_PLAN = [
  { t: "A trial balance that lies", d: "Both sides agree and it is still wrong. You learn to catch it." },
  { t: "How to find the mistake fast", d: "You look at the gap first, before you add it all again." },
  { t: "Real Paper 1 questions", d: "Six of them, against the clock. Then we go over every answer." },
];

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
