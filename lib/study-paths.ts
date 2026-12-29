/**
 * Pages people read and work on. The menu bar's trial button stays quiet there,
 * and the WhatsApp button is in the menu instead of on the page. One list, so the two
 * never drift apart.
 */
const STUDY_PATHS = [
  "/past-papers",
  "/tools",
  "/blog",
  "/losing-marks",
  "/grade-thresholds",
  "/private-candidates",
  "/results-day",
  "/search",
  "/syllabus",
  "/key-terms",
  "/questions",
  "/my-subjects",
];

export const isStudyPath = (path: string | null) => !!path && STUDY_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

/** One article: /blog/its-name. */
export const isArticlePath = (path: string | null) => !!path && path.startsWith("/blog/");

/**
 * "Results day" sits in the menu from the first results day to the last day a
 * remark can be asked for. The same days as DATES in app/results-day/rules.ts
 * (scripts/check-results-day.mjs compares them); kept here so the menu does not
 * carry that whole page's rules.
 */
export const RESULTS_ROW = { from: "2027-01-07", until: "2027-02-26" };

export function showResultsRow(now: Date): boolean {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return day >= RESULTS_ROW.from && day <= RESULTS_ROW.until;
}
