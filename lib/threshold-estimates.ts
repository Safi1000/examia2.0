/**
 * My estimate of the grade marks on each paper of the next series, and how close
 * it was. The ranges are frozen in lib/threshold-estimates.json by
 * scripts/build-threshold-estimates.mjs and are never worked out here. The real
 * marks come from the past paper data, so the score appears by itself as soon as
 * a series is added there (seo/results-day-runbook.md). Server only.
 */
import data from "@/lib/threshold-estimates.json";
import { componentMinimums } from "@/lib/my-result-data";

type Range = [low: number, high: number];

export interface EstimateRow {
  pv: string;
  max: number;
  /** The paper changes in this series, so its ranges are a percentage of the total. */
  share: boolean;
  A: Range;
  C: Range;
  E: Range;
  /** The real A mark, in the same unit as the range. Null until it is held. */
  real: number | null;
  /** How far the real mark is outside the range. 0: inside. */
  missedBy: number;
}

interface StoredSet {
  series: string;
  name: string;
  made: string;
  newestUsed: string;
  record: { from: string; to: string; papers: number; inside: number; furthestOutside: number; byCode: Record<string, number[]> };
  papers: Record<string, Array<{ pv: string; max: number; share?: boolean; A: number[]; C: number[]; E: number[] }>>;
}

/** O Level codes that sit the IGCSE papers and use their history. */
const TWIN: Record<string, string> = { "7707": "0452", "2281": "0455", "7115": "0450" };
/** From 2027 these syllabuses have new codes, so their real marks arrive under those. */
const NEW_CODE: Record<string, string> = { "0450": "0264", "7115": "7081" };

const SETS = data.sets as StoredSet[];
const newest = SETS.at(-1);

function rowsOf(set: StoredSet, code: string): EstimateRow[] {
  const realCode = Number(set.name.slice(-4)) >= 2027 ? (NEW_CODE[code] ?? code) : code;
  return (set.papers[code] ?? []).map((p) => {
    const table = componentMinimums(realCode, set.name, p.pv);
    const mark = table?.grades.find(([g]) => g === "A")?.[1] ?? null;
    // A paper with another total than expected can only be compared as a share.
    const real = mark === null || !table ? null : p.share ? Math.round((100 * mark) / table.max) : table.max === p.max ? mark : null;
    const [low, high] = p.A;
    return {
      pv: p.pv,
      max: p.max,
      share: !!p.share,
      A: [low, high],
      C: [p.C[0], p.C[1]],
      E: [p.E[0], p.E[1]],
      real,
      missedBy: real === null ? 0 : Math.max(low - real, real - high, 0),
    };
  });
}

const scoreOf = (rows: EstimateRow[]) => {
  const scored = rows.filter((r) => r.real !== null);
  return { of: scored.length, inside: scored.filter((r) => r.missedBy === 0).length };
};

/** The newest estimate for one syllabus, or null when there is none. */
export function estimateFor(code: string) {
  if (!newest) return null;
  const rows = rowsOf(newest, code);
  if (!rows.length) return null;
  const history = TWIN[code] ?? code;
  const [inside, of] = newest.record.byCode[history] ?? [0, 0];
  return {
    name: newest.name,
    made: newest.made,
    record: newest.record,
    /** The syllabus whose history was used, and how the method did on it. */
    history: { code: history, inside, of },
    rows,
    score: scoreOf(rows),
  };
}
export type Estimate = NonNullable<ReturnType<typeof estimateFor>>;

/** The score over every syllabus with real marks. An O Level paper that is also an IGCSE paper is counted once. */
export function estimateScore() {
  if (!newest) return null;
  const papers = new Map<string, EstimateRow>();
  for (const code of Object.keys(newest.papers))
    for (const r of rowsOf(newest, code)) {
      const key = `${TWIN[code] ?? code}/${r.pv}`;
      if (r.real !== null || !papers.has(key)) papers.set(key, r);
    }
  return { name: newest.name, ...scoreOf([...papers.values()]) };
}
