/**
 * Pages that say the same thing as another page here, word for word apart from
 * the syllabus code. Both stay open to students, but Google is told which one
 * is the main page (canonical), and only that one goes in the sitemap.
 *
 * Cambridge gives IGCSE and O Level one and the same syllabus under two codes
 * (compared 31 Dec 2026: 0452 and 7707, 0455 and 2281, 0264 and 7081 match line
 * by line), so one page per pair is enough. The kept page is the one with more
 * Google clicks from 22 Oct to 29 Dec 2026, and its title names both codes.
 *
 * Single past papers have their own list: lib/papers-near-copy.json.
 */
const MAIN_PAGE: Record<string, string> = {
  "/syllabus/o-level-accounting-7707": "/syllabus/igcse-accounting-0452",
  "/syllabus/o-level-economics-2281": "/syllabus/igcse-economics-0455",
  "/syllabus/o-level-business-7081": "/syllabus/igcse-business-0264",
  "/tools/economics-diagrams/o-level-economics-2281": "/tools/economics-diagrams/igcse-economics-0455",
  "/tools/formula-sheet/o-level-accounting-7707": "/tools/formula-sheet/igcse-accounting-0452",
  "/tools/formula-sheet/o-level-economics-2281": "/tools/formula-sheet/igcse-economics-0455",
  "/tools/formula-sheet/igcse-business-0264": "/tools/formula-sheet/o-level-business-7081",
  // The print version of the article: same formats, same figures.
  "/tools/accounting-formats": "/blog/igcse-o-level-accounting-formats",
};

/** The address Google should show for this page: itself, unless it repeats another. */
export const mainPage = (path: string) => MAIN_PAGE[path] ?? path;
export const isMainPage = (path: string) => !(path in MAIN_PAGE);

/** The same Cambridge syllabus under its other code. */
const OTHER_CODE: Record<string, string> = { "0452": "7707", "7707": "0452", "0455": "2281", "2281": "0455", "0264": "7081", "7081": "0264" };
export const otherCode = (code: string): string | null => OTHER_CODE[code] ?? null;
