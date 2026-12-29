/**
 * The dates behind /results-day, and what the page may still say on a given day.
 * Pure: a day goes in, facts come out, so scripts/check-results-day.mjs can test it.
 *
 * Every date was read on 25 December 2026 from Cambridge's own documents (SOURCES).
 * The two British Council Pakistan dates come from its registration page, and are the
 * same ones the private candidate page gives. The June 2027 results days were read
 * again on 29 December 2026 (key dates for 2027, and Cambridge's news page). Other centres set their own dates.
 *
 * When this window is over: read the new key dates documents, change DATES and
 * SERIES, and run the script.
 */

/** Days as YYYY-MM-DD. */
export const DATES = {
  /** The series this window is about, named as in lib/grade-thresholds.ts. */
  series: "November 2026",
  resultsALevel: "2027-01-07",
  resultsOLevel: "2027-01-14",
  /** Cambridge's own last day. Schools and the British Council close earlier. */
  entries: "2027-02-21",
  lateEntries: "2027-04-17",
  /** A private candidate in Pakistan enters through the British Council, which closes earlier. */
  privatePakistan: "2027-02-04",
  privatePakistanLate: "2027-03-17",
  /** Last day for an enquiry about a November 2026 result. */
  remark: "2027-02-26",
  examsStart: "2027-04-26",
  examsEnd: "2027-06-11",
  /** "All the results are out" is news until this day. */
  newsUntil: "2027-02-28",
  nextResultsALevel: "2027-07-28",
  nextResultsOLevel: "2027-08-17",
} as const;

/** Cambridge normally answers an enquiry within this many days of receiving it. */
export const REMARK_DAYS = 30;

export const SOURCES = [
  { label: "key dates for November 2026", href: "https://www.cambridgeinternational.org/Images/746006-key-dates-for-november-2026-series-international-.pdf" },
  { label: "key dates for June 2027", href: "https://www.cambridgeinternational.org/Images/766680-key-dates-for-june-2027-series-international-.pdf" },
  { label: "A Level results moving earlier", href: "https://www.cambridgeinternational.org/news/news-details/view/as-a-level-june-results-released-earlier-from-2027-20261030/" },
  { label: "results", href: "https://www.cambridgeinternational.org/exam-administration/results/" },
  { label: "what a statement of results shows", href: "https://www.cambridgeinternational.org/exam-administration/results/statements-of-results" },
  { label: "enquiries about results", href: "https://www.cambridgeinternational.org/ear" },
  { label: "downloading marked papers", href: "https://www.cambridgeinternational.org/exam-administration/cambridge-exams-officers-guide/phase-6-results-and-certificates/access-to-scripts/" },
  { label: "understanding marks on scripts", href: "https://www.cambridgeinternational.org/Images/757827-understanding-marks-on-scripts.pdf" },
  { label: "carry forward rules", href: "https://www.cambridgeinternational.org/Images/723192-carry-forward-regulations-supplement.pdf" },
  { label: "changing an entry", href: "https://www.cambridgeinternational.org/Images/746922-cambridge-handbook-2026.pdf" },
  { label: "June 2027 timetable", href: "https://www.cambridgeinternational.org/Images/766282-june-2027-zone-4-timetable.pdf" },
  { label: "British Council registration", href: "https://www.britishcouncil.pk/exam/international-schools-igcse-a-levels/private-candidates/registration" },
];

/** The typed message. Works for a student and for a parent. */
export const MESSAGE = [
  "Hi Hamza, can you look at a result for me and tell me honestly what you would do?",
  "",
  "Subject and level: ",
  "Grade: ",
  "Marks on each paper, if I have them: ",
  "What the grade is needed for: ",
].join("\n");

const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The day it is in Pakistan. */
export const dayInPakistan = (now: Date): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/**
 * The day it is for results: Cambridge releases them at 11 in the morning in
 * Pakistan, so until then the page still counts as the day before.
 */
export const resultsDayNow = (now: Date): string => dayInPakistan(new Date(now.getTime() - 11 * 60 * 60 * 1000));

/** "Thursday 7 January 2027", or "7 January" with both extras off. */
export function dayWords(day: string, { weekday = false, year = false } = {}): string {
  return new Intl.DateTimeFormat("en-GB", {
    ...(weekday ? { weekday: "long" as const } : {}),
    day: "numeric",
    month: "long",
    ...(year ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  })
    .format(new Date(at(day)))
    .replace(",", "");
}

export type ResultsWait = "both" | "o-level" | "none";
export type EntryState = "open" | "late" | "closed";

export interface Today {
  /** Which results are still to come. On results day itself the grade is out. */
  waiting: ResultsWait;
  /** Every result came out in the last weeks, so the page says so. */
  allOut: boolean;
  /** The day a remark must be asked for is still ahead, or is today. */
  remarkOpen: boolean;
  /** Entries for May and June 2027. */
  entries: EntryState;
  /** The same for a private candidate in Pakistan, at the British Council. */
  privateEntries: EntryState;
}

/** `results` is resultsDayNow: on a results day the page waits for 11 in the morning. */
export function todayOn(day: string, results: string = day): Today {
  return {
    waiting: results < DATES.resultsALevel ? "both" : results < DATES.resultsOLevel ? "o-level" : "none",
    allOut: results >= DATES.resultsOLevel && day <= DATES.newsUntil,
    remarkOpen: day <= DATES.remark,
    entries: day <= DATES.entries ? "open" : day <= DATES.lateEntries ? "late" : "closed",
    privateEntries: day <= DATES.privatePakistan ? "open" : day <= DATES.privatePakistanLate ? "late" : "closed",
  };
}

export interface PlanMonth {
  /** The last day this step still makes sense. */
  until: string;
  name: string;
  text: string;
}

export const PLAN: PlanMonth[] = [
  {
    until: "2027-01-31",
    name: "January",
    text: "Start with the paper that cost you the most marks. Learn one weak topic again, then do past questions on it the same day.",
  },
  {
    until: "2027-02-28",
    name: "February",
    text: "Cover everything that is left. In my classes the syllabus is finished by the end of February, so aim for the same.",
  },
  {
    until: "2027-03-31",
    name: "March",
    text: "Past papers against the clock. Mark each one with the mark scheme and write down why every mark went.",
  },
  {
    until: "2027-04-30",
    name: "April",
    text: "Full papers in one sitting, then back to the mistakes that keep repeating.",
  },
];

/** The months that are still ahead. A month already gone would only make someone feel late. */
export const planFrom = (day: string): PlanMonth[] => PLAN.filter((m) => day <= m.until);
