/**
 * "Your exact paper": one student's marks against the one table they were
 * graded on. Pure and small, so it can run on a phone without the big threshold
 * file. The rows come from lib/my-result-data.ts, which runs on the server.
 * Tested against the source data by scripts/check-my-result.mjs.
 */
import type { Qualification } from "@/lib/grade-thresholds";

/** Highest grade first: [["A*", 153], ["A", 134], ...]. */
export type Grades = Array<[grade: string, min: number]>;

export interface ResultPaper {
  /** "32": paper 3, variant 2. */
  pv: string;
  /** Lowest raw mark for each grade in `letters` of its series. null: Cambridge gives none for that grade. */
  mins: Array<number | null>;
  /** The site has this exact paper with its mark scheme. */
  page: boolean;
}

export interface ResultVariant {
  v: string;
  max: number;
  grades: Grades;
  /** Papers whose own table is held, in paper order. A missing one is left out. */
  papers: ResultPaper[];
}

export interface ResultSeries {
  /** "June 2026" */
  name: string;
  /** Cambridge's own PDF. */
  source: string;
  /** Grades Cambridge gives on a single paper, highest first: "ABCDE". There is no A* on one paper. */
  letters: string;
  /** Start of the paper page addresses: "/past-papers/a-level-business-9609/may-june-2026". */
  base: string;
  variants: ResultVariant[];
}

export interface ResultLevel {
  q: Qualification;
  /** Raw marks of Paper 1, Paper 2, ... */
  papers: number[];
  factors: number[];
  max: number;
  series: ResultSeries[];
}

export interface ResultData {
  code: string;
  /** "/past-papers/a-level-business-9609" */
  hub: string;
  /** A Level before AS Level. */
  levels: ResultLevel[];
}

/** "June 2026" as it is written in the address: "june-2026". */
export const seriesParam = (name: string) => name.toLowerCase().replace(" ", "-");

/** Cambridge writes AS grades in lower case. */
export const shownGrade = (q: Qualification, g: string) => (q === "AS Level" ? g.toLowerCase() : g);

/** "an A*", "a B"; AS grades read better as "grade a". */
export function oneGrade(q: Qualification, g: string): string {
  if (q === "AS Level") return `grade ${g.toLowerCase()}`;
  return `${/^[AEF]/.test(g) ? "an" : "a"} ${g}`;
}

/** Cambridge's weighted total, rounded to a whole mark (same sum as weightedTotal in lib/grade-predictor.ts). */
export const totalOf = (level: Pick<ResultLevel, "factors">, marks: number[]) => Math.round(marks.reduce((sum, m, i) => sum + m * level.factors[i], 0));

/** Same words as markError in lib/grade-predictor.ts, kept here so a phone never downloads every table for them. */
export function markProblem(value: string, max: number, what = "This paper"): string | null {
  if (value === "") return null;
  const m = Number(value);
  if (!Number.isFinite(m) || m < 0) return "Enter a mark of 0 or more.";
  if (!Number.isInteger(m)) return "Use whole marks.";
  if (m > max) return `${what} is out of ${max}.`;
  return null;
}

export interface MyGrade {
  /** null: below the lowest grade in the table. */
  grade: string | null;
  /** The next grade up and the marks missing. null at the top grade. */
  up: { grade: string; short: number } | null;
}

export function gradeFor(grades: Grades, total: number): MyGrade {
  const at = grades.findIndex(([, min]) => total >= min);
  const grade = at === -1 ? null : grades[at][0];
  const next = at === -1 ? grades[grades.length - 1] : at > 0 ? grades[at - 1] : null;
  return { grade, up: next ? { grade: next[0], short: next[1] - total } : null };
}

export interface CostlyPaper {
  num: string;
  pv: string;
  page: boolean;
  mark: number;
  /** The grade compared with, and where it started on this paper. */
  grade: string;
  min: number;
}

/**
 * The paper with the most marks to win back: how far each mark sits below the
 * next grade's minimum on that paper, weighted the way it counts in the total.
 * One paper has no A*, so an A* is compared with the A. Null when no paper is below.
 */
export function costliestPaper(level: ResultLevel, series: ResultSeries, variant: ResultVariant, marks: number[], next: string): CostlyPaper | null {
  const grade = next === "A*" ? "A" : next;
  const col = series.letters.indexOf(grade);
  if (col === -1) return null;
  let best: CostlyPaper | null = null;
  let most = 0;
  for (const p of variant.papers) {
    const num = p.pv.slice(0, -1);
    const i = Number(num) - 1;
    const min = p.mins[col];
    if (min === null) continue;
    const lost = (min - marks[i]) * level.factors[i];
    if (lost > most) {
      most = lost;
      best = { num, pv: p.pv, page: p.page, mark: marks[i], grade, min };
    }
  }
  return best;
}
