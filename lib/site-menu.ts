import { MY_SUBJECTS, codeInPath, keptCode, type MySubject } from "@/lib/my-subjects-list";

/**
 * The public site's one menu (29 Dec 2026): the same words on a phone (bar at the
 * bottom) and a laptop (bar at the top). Drawn by components/landing/Nav.tsx.
 */
export type Place = "papers" | "topics" | "search" | "grades" | "more";

export const PLACES: Record<Place, { label: string; title: string; hub: string }> = {
  papers: { label: "Papers", title: "Past papers", hub: "/past-papers" },
  topics: { label: "Topics", title: "Questions by topic", hub: "/past-papers/topics" },
  search: { label: "Search", title: "Search", hub: "/search" },
  grades: { label: "Grades", title: "Grades and marks needed", hub: "/grade-thresholds" },
  more: { label: "More", title: "More", hub: "/tools" },
};

/** The page a place opens for one subject. */
export function placeHref(place: Place, s: MySubject | null): string {
  if (!s) return PLACES[place].hub;
  if (place === "papers") return `/past-papers/${s.papers}`;
  if (place === "topics") return `/past-papers/${s.papers}/topics`;
  if (place === "grades") return `/grade-thresholds/${s.marks}`;
  return PLACES[place].hub;
}

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** Which place an address belongs to. Null on pages about me and my classes, and on the homepage. */
export function placeOf(path: string): Place | null {
  if (path === "/search" || path === "/past-papers/search") return "search";
  if (path === "/past-papers/progress") return "more";
  if (/^\/past-papers\/(?:[^/]+\/)?(?:topics|question-map|most-repeated-topics)(?:\/|$)/.test(path)) return "topics";
  if (under(path, "/past-papers")) return "papers";
  if (under(path, "/grade-thresholds") || path === "/tools/grade-predictor" || path === "/results-day") return "grades";
  if (["/blog", "/tools", "/key-terms", "/syllabus", "/my-subjects", "/questions", "/losing-marks", "/private-candidates", "/online-classes"].some((r) => under(path, r))) return "more";
  return null;
}

/**
 * The subject a place opens straight away: the one this page is about, or else the last one they opened.
 * A page about two subjects that are both new to them gives null, so the menu asks instead of guessing.
 */
export function subjectFor(path: string, last: string | null): MySubject | null {
  const here = codeInPath(path);
  const named = new Set((path.match(/\d{4}/g) ?? []).map(keptCode).filter(Boolean));
  const code = here ?? (named.size > 1 && !(last && named.has(last)) ? null : last);
  return MY_SUBJECTS.find((s) => s.code === code) ?? null;
}

/** The three columns of the subject picker, in the words students use. */
export const PICK_LEVELS = [
  { level: "O Level", label: "O Level" },
  { level: "IGCSE", label: "IGCSE" },
  { level: "AS and A Level", label: "AS / A Level" },
] as const;

const OPEN = "ht-open-menu";
/** For the subject button on a page: opens the menu at a place. */
export const openMenu = (place: Place) => window.dispatchEvent(new CustomEvent<Place>(OPEN, { detail: place }));
export function onOpenMenu(run: (place: Place) => void) {
  const f = (e: Event) => run((e as CustomEvent<Place>).detail);
  window.addEventListener(OPEN, f);
  return () => window.removeEventListener(OPEN, f);
}
