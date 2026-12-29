/**
 * The grade threshold pages (/grade-thresholds and one page per syllabus),
 * built only from Cambridge's official tables in lib/grade-thresholds.ts.
 * AS and A Level share a syllabus code, so they share one page.
 */
import { NEXT_SESSION, SESSIONS, THRESHOLDS, type Qualification, type SyllabusThresholds, type ThresholdSet } from "@/lib/grade-thresholds";
import { marksNeeded, sessionsOf, targetGrades } from "@/lib/grade-predictor";

export { seriesSpan, sessionsOf } from "@/lib/grade-predictor";

export type Session = (typeof SESSIONS)[number];

export interface ThresholdPage {
  slug: string;
  code: string;
  subject: SyllabusThresholds["subject"];
  /** "O Level", "IGCSE" or "AS and A Level". */
  level: string;
  /** "O Level Accounting 7707". */
  name: string;
  syllabuses: SyllabusThresholds[];
}

const levelName = (q: Qualification[]) => (q.includes("AS Level") ? "AS and A Level" : q[0]);
const subjectWord = (s: string) => (s === "Business" ? "Business" : s);

export const THRESHOLD_PAGES: ThresholdPage[] = (() => {
  const byCode = new Map<string, SyllabusThresholds[]>();
  for (const t of THRESHOLDS) byCode.set(t.code, [...(byCode.get(t.code) ?? []), t]);
  // O Level first (the biggest group in Pakistan), then IGCSE, then AS and A Level.
  const order = ["7707", "2281", "7115", "0452", "0455", "0450", "9706", "9708", "9609"];
  return [...byCode.entries()]
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([code, list]) => {
      const level = levelName(list.map((l) => l.qualification));
      const subject = list[0].subject;
      const slugLevel = level === "AS and A Level" ? "a-level" : level === "O Level" ? "o-level" : "igcse";
      return {
        slug: `${slugLevel}-${subject.toLowerCase()}-${code}`,
        code,
        subject,
        level,
        name: `${level} ${subjectWord(subject)} ${code}`,
        syllabuses: list,
      };
    });
})();

export const thresholdPage = (slug: string) => THRESHOLD_PAGES.find((p) => p.slug === slug) ?? null;

export const pct = (n: number, max: number) => Math.round((n / max) * 100);

const listed = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * The sessions held, by name, oldest first, years with the same months joined:
 * "March, June and November in 2024 and 2025, and March and June in 2026".
 */
export function seriesNamed(s: SyllabusThresholds): string {
  const groups: Array<{ months: string[]; years: string[] }> = [];
  const byYear = new Map<string, string[]>();
  for (const x of [...sessionsOf(s)].reverse()) {
    const [month, year] = x.split(" ");
    byYear.set(year, [...(byYear.get(year) ?? []), month]);
  }
  for (const [year, months] of byYear) {
    const last = groups[groups.length - 1];
    if (last && last.months.join() === months.join()) last.years.push(year);
    else groups.push({ months, years: [year] });
  }
  const parts = groups.map((g) => `${listed(g.months)} in ${listed(g.years)}`);
  return parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

/** The one variant every March table holds ("2"), or null when there is no March table or it holds more. */
export function marchVariant(s: SyllabusThresholds): string | null {
  const march = sessionsOf(s).filter((x) => x.startsWith("March"));
  const found = new Set(march.flatMap((x) => Object.keys(s.sessions[x].variants)));
  return found.size === 1 ? [...found][0] : null;
}

/** The variant with the lowest and highest minimum for a grade in one session. */
export function spread(s: SyllabusThresholds, session: Session, grade: string) {
  const sets = Object.entries(s.sessions[session]?.variants ?? {}).filter(([, v]) => typeof v.thresholds[grade] === "number");
  if (!sets.length) return null;
  const vals = sets.map(([variant, v]) => ({ variant, min: v.thresholds[grade], max: v.max }));
  vals.sort((a, b) => a.min - b.min);
  return { low: vals[0], high: vals[vals.length - 1] };
}

/** Grades in the order Cambridge lists them for this syllabus. */
export function gradesOf(s: SyllabusThresholds): string[] {
  const first: ThresholdSet | undefined = Object.values(s.sessions[sessionsOf(s)[0]]?.variants ?? {})[0];
  return Object.keys(first?.thresholds ?? {});
}

/** Targets: the highest minimum for each top grade in the sessions held. */
export function safeTargets(s: SyllabusThresholds) {
  return targetGrades(s)
    .map((g) => marksNeeded(s, g))
    .filter((n): n is NonNullable<typeof n> => !!n);
}

/** Average minimum for a grade in a session, as a percentage of the total. */
export function averagePct(s: SyllabusThresholds, session: Session, grade: string): number | null {
  const v = Object.values(s.sessions[session]?.variants ?? {}).filter((x) => typeof x.thresholds[grade] === "number");
  if (!v.length) return null;
  return Math.round(v.reduce((sum, x) => sum + (x.thresholds[grade] / x.max) * 100, 0) / v.length);
}

export const gradeShown = (q: Qualification, g: string) => (q === "AS Level" && g !== "U" ? g.toLowerCase() : g);

/** A Level before AS Level when both are there: the full result is what most people come for. */
export const rank = (q: string) => (q === "A Level" ? 0 : q === "AS Level" ? 2 : 1);

const LIST = "https://www.cambridgeinternational.org/programmes-and-qualifications/";
/** Cambridge's own page listing every threshold table for a level (seo/results-day-runbook.md). */
export const cambridgeList = (level: string) =>
  level === "O Level"
    ? `${LIST}cambridge-upper-secondary/cambridge-o-level/grade-threshold-tables/`
    : level === "IGCSE"
      ? `${LIST}cambridge-upper-secondary/cambridge-igcse/grade-threshold-tables/`
      : `${LIST}cambridge-advanced/cambridge-international-as-and-a-levels/grade-threshold-tables/`;

/** "7 January 2027" as 2027-01-07, to compare with the day it is in Pakistan. */
const dayOf = (words: string) => new Date(`${words} UTC`).toISOString().slice(0, 10);

/**
 * The next series, while its table is not on this page. `day` is YYYY-MM-DD in
 * Pakistan. Once every results day of the page has come, `out` is true: the page
 * then says the results are out and points at Cambridge, never "not out yet".
 */
export function pendingOf(p: ThresholdPage, day: string) {
  const next = NEXT_SESSION;
  if (!next) return null;
  const waiting = p.syllabuses.filter((s) => !s.sessions[next.name]);
  if (!waiting.length) return null;
  const byDate = new Map<string, string[]>();
  for (const s of [...waiting].sort((x, y) => rank(y.qualification) - rank(x.qualification))) {
    const d = next.resultsDay[s.qualification];
    byDate.set(d, [...(byDate.get(d) ?? []), s.qualification]);
  }
  const join = (xs: string[]) => (xs.length === 2 && xs[0] === "AS Level" && xs[1] === "A Level" ? "AS and A Level" : xs.join(" and "));
  const parts = [...byDate.entries()].map(([d, qs]) => `${join(qs)} results on ${d}`);
  return {
    name: next.name,
    checked: next.checked,
    source: next.source,
    text: `Cambridge releases ${next.name} ${parts.join(", and ")}.`,
    out: [...byDate.keys()].every((d) => dayOf(d) <= day),
    list: cambridgeList(p.level),
  };
}
