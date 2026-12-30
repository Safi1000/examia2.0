/**
 * Which single past paper pages Google is asked to show. Past papers are what
 * students come for, so a page is hidden only when all of this is true:
 * - it is on lib/papers-never-clicked.json: not one Google click from October to
 *   29 December 2026, and from 2022 to 2024 (newer papers all stay);
 * - it has nothing of my own on it: no worked solution, no notes on where marks
 *   were lost. A page comes back by itself once it gets either.
 * Hidden pages stay open to students and to other search engines.
 *
 * Decided 30 Dec 2026, after Google stopped ranking most of the site on 28 Dec
 * (seo/PROGRESS.md). To undo it, empty the list.
 */
import type { Metadata } from "next";
import { solutionFor } from "@/components/papers/WorkedSolution";
import neverClicked from "@/lib/papers-never-clicked.json";
import { reportForPaper } from "@/lib/examiner-reports";
import { PAST_PAPER_SYLLABI, filesFor, type Paper } from "@/lib/past-papers";
import { searchRobots, sessionInSearch } from "@/lib/search-visible";

const NEVER_CLICKED = new Set<string>(neverClicked);
const SLUGS = new Map<string, string>(PAST_PAPER_SYLLABI.map((s) => [s.code, s.slug]));

const hasOwnHelp = (p: Paper) => !!solutionFor(filesFor(p).qp.name) || (reportForPaper(p)?.mistakes.length ?? 0) > 0;
const hiddenFromGoogle = (p: Paper) => NEVER_CLICKED.has(`${SLUGS.get(p.code)}/${p.slug}`) && !hasOwnHelp(p);

export const paperInGoogle = (p: Paper) => sessionInSearch(p.session) && !hiddenFromGoogle(p);

/** Old years are hidden everywhere; the pages nobody clicked only from Google. */
export function paperRobots(p: Paper): Pick<Metadata, "robots"> {
  if (!sessionInSearch(p.session)) return searchRobots(false);
  return hiddenFromGoogle(p) ? { robots: { googleBot: { index: false, follow: true } } } : {};
}
