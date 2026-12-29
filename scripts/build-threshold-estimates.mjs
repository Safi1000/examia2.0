/**
 * Works out my estimate of the lowest A, C and E mark on every paper of one
 * series, before Cambridge publishes it, and freezes it in
 * lib/threshold-estimates.json with the date. The site only ever reads that
 * file, so the score printed on results day is a score of what was really said.
 *
 * The steps, the same for every paper:
 *   1. Take the last three series of the same paper and variant with the same
 *      total, 2022 or later (2020 and 2021 were graded differently).
 *   2. Average them and round: that is the middle of the range.
 *   3. Go through every earlier series the same way and note how far out the
 *      middle was for that syllabus and paper number. The range reaches far
 *      enough either side to have held 8 in 10 of those, and at least 1 mark.
 * O Level 7707, 2281 and 7115 sit the same papers as IGCSE 0452, 0455 and 0450,
 * so they use that longer history (lib/findings.json counts the matches).
 *
 * The record is worked out the same way, one series at a time, and each one sees
 * only the series before it.
 *
 *   node scripts/build-threshold-estimates.mjs s27 2027-04-01   adds one series
 *   node scripts/build-threshold-estimates.mjs --check          recalculates all, changes nothing
 *
 * A series that is already in the file is never written again.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LIB = join(dirname(fileURLToPath(import.meta.url)), "..", "lib");
const FILE = join(LIB, "threshold-estimates.json");
const GRADES = JSON.parse(readFileSync(join(LIB, "past-paper-meta.json"), "utf8")).g;

const CODES = ["0452", "0455", "0450", "9706", "9708", "9609"];
const HISTORY = { 7707: "0452", 2281: "0455", 7115: "0450" };
const ALL = [...Object.keys(HISTORY), ...CODES].sort();
/** Papers whose size or syllabus changes for 2027 (lib/syllabus-changes-2027.ts): their estimate is a share of the total, not a mark. */
const NEW_IN_2027 = new Set(["0452-1", "7707-1", "0455-1", "0455-2", "2281-1", "2281-2", "0450-1", "0450-2", "7115-1", "7115-2"]);
const LETTERS = ["A", "C", "E"];
const PAPER = /^[1-4][123]$/;
const FROM = 22;
const TESTED = 4;

const order = (s) => Number(s.slice(1)) * 10 + "msw".indexOf(s[0]);
const SERIES = [...new Set(Object.keys(GRADES).map((k) => k.split("_")[1]))].filter((s) => Number(s.slice(1)) >= FROM).sort((a, b) => order(a) - order(b));
const nameOf = (s) => `${{ m: "March", s: "June", w: "November" }[s[0]]} 20${s.slice(1)}`;
const stop = (message) => {
  console.error(`build-threshold-estimates: ${message}`);
  process.exit(1);
};

function real(code, series, pv, letter) {
  const g = GRADES[`${code}_${series}`];
  const row = g?.[1][pv];
  const mark = row?.[g[0].indexOf(letter) + 1];
  return row && g[0].includes(letter) && mark > 0 ? { max: row[0], mark } : null;
}

/** The middle: the last three marks before `series`, averaged. Null with fewer than three. */
function middle(code, series, pv, letter, max) {
  const past = SERIES.filter((s) => order(s) < order(series))
    .map((s) => real(code, s, pv, letter))
    .filter((r) => r?.max === max)
    .slice(-3);
  return past.length === 3 ? Math.round(past.reduce((n, r) => n + r.mark, 0) / 3) : null;
}

/** Every estimate this method would have made for one syllabus, paper number and grade before `series`, with how far out it was. */
function pastTries(code, num, letter, series) {
  const out = [];
  for (const s of SERIES.filter((x) => order(x) < order(series)))
    for (const v of "123") {
      const r = real(code, s, `${num}${v}`, letter);
      const mid = r && middle(code, s, `${num}${v}`, letter, r.max);
      if (r && mid !== null) out.push(Math.abs(mid - r.mark));
    }
  return out.sort((a, b) => a - b);
}

function rangeFor(code, series, pv, letter, max) {
  const mid = middle(code, series, pv, letter, max);
  const tries = pastTries(code, pv[0], letter, series);
  if (mid === null || !tries.length) return null;
  const reach = Math.max(1, tries[Math.ceil(0.8 * tries.length) - 1]);
  return [Math.max(0, mid - reach), Math.min(max, mid + reach)];
}

/** How the A ranges did on the last four June and November series before `series`. */
function recordBefore(series) {
  const tested = SERIES.filter((s) => s[0] !== "m" && order(s) < order(series)).slice(-TESTED);
  const byCode = {};
  let furthest = 0;
  for (const code of CODES) {
    const box = (byCode[code] = [0, 0]);
    for (const s of tested)
      for (const pv of Object.keys(GRADES[`${code}_${s}`]?.[1] ?? {}).filter((x) => PAPER.test(x))) {
        const r = real(code, s, pv, "A");
        const range = r && rangeFor(code, s, pv, "A", r.max);
        if (!range) continue;
        box[1]++;
        const out = Math.max(range[0] - r.mark, r.mark - range[1], 0);
        if (!out) box[0]++;
        furthest = Math.max(furthest, out);
      }
  }
  const total = Object.values(byCode).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  return { from: nameOf(tested[0]), to: nameOf(tested.at(-1)), papers: total[1], inside: total[0], furthestOutside: furthest, byCode };
}

/** One frozen set. The papers listed are the ones the syllabus had in the same month a year before. */
function setFor(series, made) {
  const before = `${series[0]}${Number(series.slice(1)) - 1}`;
  const papers = {};
  for (const code of ALL) {
    const last = GRADES[`${code}_${before}`]?.[1];
    if (!last) stop(`no grade marks for ${code} ${nameOf(before)}, and the estimate needs them`);
    papers[code] = Object.keys(last)
      .filter((pv) => PAPER.test(pv))
      .sort()
      .flatMap((pv) => {
        const max = last[pv][0];
        const share = Number(series.slice(1)) >= 27 && NEW_IN_2027.has(`${code}-${pv[0]}`);
        const ranges = LETTERS.map((l) => rangeFor(HISTORY[code] ?? code, series, pv, l, max));
        if (ranges.some((r) => !r)) return [];
        const shown = share ? ranges.map(([lo, hi]) => [Math.floor((100 * lo) / max), Math.ceil((100 * hi) / max)]) : ranges;
        return [{ pv, max, ...(share ? { share } : {}), A: shown[0], C: shown[1], E: shown[2] }];
      });
  }
  const used = SERIES.filter((s) => order(s) < order(series)).at(-1);
  return { series, name: nameOf(series), made, newestUsed: nameOf(used), record: recordBefore(series), papers };
}

const file = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { about: "Made by scripts/build-threshold-estimates.mjs and frozen on the day it was made. Never edit it: the score on results day depends on it.", sets: [] };
const [first, made] = process.argv.slice(2);

if (first === "--check") {
  for (const set of file.sets) {
    if (JSON.stringify(setFor(set.series, set.made)) !== JSON.stringify(set)) stop(`${set.name} does not match its own steps. Either the file was edited or an older grade mark was corrected.`);
    const rows = Object.values(set.papers).flat();
    if (rows.some((r) => LETTERS.some((l) => r[l][0] > r[l][1] || r[l][1] > (r.share ? 100 : r.max)))) stop(`${set.name} has a range that cannot be right`);
    console.log(`${set.name}: ${rows.length} papers, made ${set.made}, matches. Record ${set.record.inside} of ${set.record.papers}.`);
  }
} else {
  if (!/^[msw]\d\d$/.test(first ?? "") || !/^20\d\d-\d\d-\d\d$/.test(made ?? "")) stop("say the series and today's date, for example: s27 2027-04-01");
  if (file.sets.some((s) => s.series === first)) stop(`${nameOf(first)} is already frozen. It is never written twice.`);
  if (Object.keys(GRADES).some((k) => order(k.split("_")[1]) >= order(first))) stop(`grade marks for ${nameOf(first)} or later are already here, so this would not be an estimate`);
  if (first[0] === "s" && !GRADES[`0452_w${Number(first.slice(1)) - 1}`]) stop("add last November's grade marks first");
  const set = setFor(first, made);
  file.sets.push(set);
  writeFileSync(FILE, `${JSON.stringify(file, null, 1).replace(/\[\s+(\d+),\s+(\d+)\s+\]/g, "[$1, $2]")}\n`);
  console.log(`${set.name}: ${Object.values(set.papers).flat().length} papers frozen.`, set.record);
}
