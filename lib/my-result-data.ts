/**
 * Builds the rows behind "Your exact paper" for one syllabus: the totals from
 * lib/grade-thresholds.ts and each paper's own minimums from the past paper data.
 * Server only (it reads the big files): hand the result to the page, or let the
 * phone fetch it from /grade-thresholds/data/[code].
 */
import type { ResultData, ResultLevel, ResultPaper } from "@/lib/my-result";
import { PAST_PAPER_SYLLABI, papersFor, seriesHref, thresholdsFor, type ComponentThresholds, type Paper, type PaperSession } from "@/lib/past-papers";
import { THRESHOLD_PAGES, sessionsOf } from "@/lib/threshold-pages";

const LETTER: Record<string, PaperSession["s"]> = { March: "m", June: "s", November: "w" };

/** "June 2026" as the past papers write it. */
function sessionOf(series: string): Pick<PaperSession, "s" | "y"> | null {
  const [month, year] = series.split(" ");
  return LETTER[month] && Number(year) ? { s: LETTER[month], y: Number(year) } : null;
}

/** Cambridge's minimum raw marks for one paper in one series, or null when they are not held. */
export function componentMinimums(code: string, series: string, pv: string): ComponentThresholds | null {
  const session = sessionOf(series);
  // thresholdsFor reads only these three, so a paper whose file is held back still has its numbers.
  return session ? thresholdsFor({ code, session, pv } as Paper) : null;
}

export function resultData(code: string): ResultData | null {
  const page = THRESHOLD_PAGES.find((p) => p.code === code);
  const pp = PAST_PAPER_SYLLABI.find((s) => s.code === code);
  if (!page || !pp) return null;
  // Papers with a page and a mark scheme here, by address.
  const pages = new Set(papersFor(code).filter((p) => p.ms).map((p) => p.slug));
  const levels: ResultLevel[] = [...page.syllabuses]
    .sort((a, b) => Number(b.qualification === "A Level") - Number(a.qualification === "A Level"))
    .map((s) => ({
      q: s.qualification,
      papers: s.papers,
      factors: s.factors,
      max: s.max,
      series: sessionsOf(s).map((name) => {
        const session = sessionOf(name);
        const base = session ? seriesHref(pp.slug, session as PaperSession) : "";
        const variants = Object.entries(s.sessions[name].variants)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([v, set]) => ({
            v,
            set,
            rows: s.papers.flatMap((max, i) => {
              const row = componentMinimums(code, name, `${i + 1}${v}`);
              // A table for a paper of another size is not this student's paper: leave it out.
              return row && row.max === max ? [{ pv: `${i + 1}${v}`, grades: new Map(row.grades) }] : [];
            }),
          }));
        const letters = variants.flatMap((x) => x.rows.map((r) => [...r.grades.keys()].join(""))).sort((a, b) => b.length - a.length)[0] ?? "";
        return {
          name,
          source: s.sessions[name].source,
          letters,
          base,
          variants: variants.map(({ v, set, rows }) => ({
            v,
            max: set.max,
            grades: Object.entries(set.thresholds),
            papers: rows.map(
              ({ pv, grades }): ResultPaper => ({
                pv,
                mins: [...letters].map((g) => grades.get(g) ?? null),
                page: pages.has(`${base.split("/").pop()}-paper-${pv}`),
              }),
            ),
          })),
        };
      }),
    }));
  return { code, hub: `/past-papers/${pp.slug}`, levels };
}
