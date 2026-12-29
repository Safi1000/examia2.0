/**
 * The scale lib/fair-mark.ts reads a mark from, for any paper. Server only: it
 * reads the grade marks of every paper. Null whenever it can't be said fairly:
 * no grade marks for this paper, fewer than 9 papers to compare it with, or a
 * paper from 2020 or 2021, when grading was different.
 */
import { fairPoints, median, type FairScale } from "@/lib/fair-mark";
import { papersFor, thresholdsFor, type Paper } from "@/lib/past-papers";

const FROM = 2022;
const ENOUGH = 9;
const cache = new Map<string, Record<string, number> | null>();

/** The middle mark for each grade on this kind of paper (same syllabus, paper number and total) since 2022. */
function usualMarks(p: Paper, max: number): Record<string, number> | null {
  const id = `${p.code}/${p.num}/${max}`;
  const known = cache.get(id);
  if (known !== undefined) return known;
  const marks = papersFor(p.code)
    .filter((o) => o.num === p.num && o.session.y >= FROM && /[123]$/.test(o.pv))
    .map((o) => thresholdsFor(o))
    .filter((t) => t?.max === max);
  const usual: Record<string, number> = {};
  if (marks.length >= ENOUGH) {
    const byGrade = new Map<string, number[]>();
    for (const t of marks) for (const [g, n] of t!.grades) byGrade.set(g, [...(byGrade.get(g) ?? []), n]);
    for (const [g, ns] of byGrade) if (ns.length >= ENOUGH) usual[g] = median(ns);
  }
  const out = usual.A == null ? null : usual;
  cache.set(id, out);
  return out;
}

export function fairScale(p: Paper): FairScale | null {
  if (p.session.y < FROM) return null;
  const t = thresholdsFor(p);
  const a = t?.grades.find(([g]) => g === "A")?.[1];
  if (!t || a == null) return null;
  const usual = usualMarks(p, t.max);
  if (!usual) return null;
  const gap = ((a - usual.A) / t.max) * 100;
  return { max: t.max, points: fairPoints(t.max, t.grades, usual), feel: gap <= -4 ? "harder" : gap >= 4 ? "easier" : "normal", a, usualA: Math.round(usual.A) };
}
