import { weeklyTime } from "@/lib/timetable";

/**
 * A class that has a start date but no place in the weekly timetable yet. The
 * public pages name it where they would say "no weekly class just now". Once the
 * class is added to the timetable (lib/timetable.ts), all of this goes quiet.
 *
 * Facts from Hamza, 27 and 28 December 2026: classes from Monday 18 January 2027,
 * Monday to Friday, 40 minutes, a test on Saturday; one open class, free, on
 * Saturday 16 January at 3 PM. The daily class is 6:20 to 7:00 PM, Pakistan time
 * (Hamza, 31 December 2026).
 */
const OPEN_CLASS_ENDS = Date.parse("2027-01-16T15:40:00+05:00");
const FIRST_DAY = Date.parse("2027-01-18T00:00:00+05:00");

/** open: the free class is still to come. soon: it has passed, classes have not begun. running: they have. */
export type StartPhase = "open" | "soon" | "running";
export const startPhase = (now: number): StartPhase => (now < OPEN_CLASS_ENDS ? "open" : now < FIRST_DAY ? "soon" : "running");

/** Is this the class with a start date? `level` as any page names it ("O Level", "IGCSE", "O Level / IGCSE"). */
export const startsSoon = (level: string | undefined, subject: string | undefined) =>
  subject === "Accounting" && /O Level|IGCSE/.test(level ?? "") && !weeklyTime("O", "Accounting");
/** The same question for pages that list every class. */
export const hasNextStart = () => startsSoon("IGCSE", "Accounting");

const RUNS = "Monday to Friday, 6:20 to 7:00 PM Pakistan time, with a test every Saturday.";
const FREE = "The first class is free. It is on Saturday 16 January at 3 PM, Pakistan time.";

export const START_WORDS: Record<"line" | "short" | "title" | "body" | "foot" | "form" | "button" | "message", Record<StartPhase, string>> = {
  /** Under a table of class times. */
  line: {
    open: `IGCSE and O Level Accounting starts on Monday 18 January. It runs ${RUNS} ${FREE}`,
    soon: `IGCSE and O Level Accounting starts on Monday 18 January. It runs ${RUNS} Message me to join.`,
    running: `IGCSE and O Level Accounting runs ${RUNS} Message me to join.`,
  },
  /** In the place of a time. */
  short: { open: "Starts Monday 18 January", soon: "Starts Monday 18 January", running: "6:20 to 7:00 PM" },
  title: {
    open: "The next Accounting class starts on 18 January",
    soon: "The next Accounting class starts on 18 January",
    running: "Join the Accounting class",
  },
  body: {
    open: "You can do the chapters. Then one question mixes three of them. That is what these classes are for. You solve, and I help you where you get stuck. Come to the first class free. Saturday 16 January, 3 PM Pakistan time.",
    soon: "You can do the chapters. Then one question mixes three of them. That is what these classes are for. You solve, and I help you where you get stuck.",
    running: "You can do the chapters. Then one question mixes three of them. That is what these classes are for. You solve, and I help you where you get stuck.",
  },
  /** At the foot of papers, tools and articles; a link follows. */
  foot: {
    open: "My O Level and IGCSE Accounting class starts on Monday 18 January. The first class is free, on Saturday 16 January.",
    soon: "My O Level and IGCSE Accounting class starts on Monday 18 January.",
    running: `My O Level and IGCSE Accounting class runs ${RUNS}`,
  },
  form: {
    open: `O Level and IGCSE Accounting starts on Monday 18 January. ${FREE}`,
    soon: "O Level and IGCSE Accounting starts on Monday 18 January.",
    running: `O Level and IGCSE Accounting runs ${RUNS}`,
  },
  button: { open: "Join the free class on WhatsApp", soon: "Message me on WhatsApp", running: "Message me on WhatsApp" },
  message: {
    open: "Hi, I'd like to join the free Accounting class on Saturday 16 January.",
    soon: "Hi, I'd like to join the O Level / IGCSE Accounting class.",
    running: "Hi, I'd like to join the O Level / IGCSE Accounting class.",
  },
};

/** What Google shows, set when the site is built. */
export function startDescription(now = Date.now()): string {
  const p = startPhase(now);
  return `Live classes for O Level Accounting 7707 and IGCSE Accounting 0452. ${
    p === "running" ? "Monday to Friday, 6:20 to 7:00 PM Pakistan time. Message me to join." : p === "soon" ? "They start on Monday 18 January. Message me to join." : "They start on Monday 18 January. The first class is free, on Saturday 16 January."
  }`;
}
