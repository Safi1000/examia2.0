/**
 * Works out every number printed on /past-papers/predicted-papers and in
 * components/study/JuneNovember.tsx, from the site's own data files:
 *   lib/past-paper-tags.json  the syllabus topics each question tests, main one first
 *   lib/past-paper-meta.json  Cambridge's component grade marks (g)
 * Writes lib/findings.json and public/data/predicted-papers-test.csv.
 * The random orders use a fixed seed, so the same data always gives the same file.
 *
 * Run from the site folder after new papers, topics or grade marks are added:
 *   node scripts/build-findings.mjs
 * Then read both pages again: the numbers change by themselves, the sentences around them do not.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => JSON.parse(readFileSync(join(ROOT, "lib", `${name}.json`), "utf8"));
const TAGS = read("past-paper-tags");
const GRADES = read("past-paper-meta").g;

const SHUFFLES = 2000;
const SEED = 20261229;
/** The O Level codes 7707, 2281 and 7115 are left out throughout: they sit the same papers as the IGCSE codes. */
const CODES = ["0452", "0455", "0450", "9706", "9708", "9609"];

const yearOf = (series) => 2000 + Number(series.slice(1));
/** Exam order: February/March, May/June, October/November. */
const order = (series) => yearOf(series) * 10 + "msw".indexOf(series[0]);
const inOrder = (a, b) => order(a) - order(b);
const round = (x, places = 1) => Number(x.toFixed(places));
const pct = (hit, of) => round((100 * hit) / of);
function need(ok, message) {
  if (!ok) throw new Error(`build-findings: ${message}`);
}

/* ---------- Questions, grouped by paper ---------- */

/** code → variant ("22") → series → [[main topic, second topic?], ...] */
const papers = {};
for (const [id, topics] of Object.entries(TAGS)) {
  if (!topics.length) continue;
  const [code, series, pv] = id.split("#")[0].split("_");
  (((papers[code] ??= {})[pv] ??= {})[series] ??= []).push(topics);
}

/* ---------- 1. Is a topic ever due? ---------- */

const WRITTEN = [["0452", "22"], ["0455", "22"], ["0450", "12"], ["0450", "22"], ["9706", "22"], ["9706", "32"], ["9708", "22"], ["9708", "42"], ["9609", "12"], ["9609", "22"]];

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Each run is one paper's sittings in order; each sitting is the set of topics it tested. */
function runsSince(year) {
  return WRITTEN.map(([code, pv]) => {
    const bySeries = papers[code]?.[pv];
    need(bySeries, `no questions for ${code}/${pv}`);
    const sittings = Object.keys(bySeries).filter((s) => yearOf(s) >= year).sort(inOrder).map((s) => new Set(bySeries[s].flat()));
    return { sittings, topics: [...new Set(sittings.flatMap((s) => [...s]))] };
  });
}

/** For every topic and every sitting: was it in all of the last `lag` papers, or in none of them, and did it come up next? */
function test(runs, lag) {
  const all = { hit: 0, of: 0 };
  const none = { hit: 0, of: 0 };
  for (const { sittings, topics } of runs)
    for (const t of topics) {
      const seen = sittings.map((s) => s.has(t));
      for (let i = lag; i < seen.length; i++) {
        const before = seen.slice(i - lag, i);
        const box = before.every(Boolean) ? all : before.some(Boolean) ? null : none;
        if (!box) continue;
        box.of++;
        if (seen[i]) box.hit++;
      }
    }
  return { all, none };
}

const due = [2020, 2023].map((since) => {
  const runs = runsSince(since);
  return {
    since,
    papers: runs.reduce((n, r) => n + r.sittings.length, 0),
    tests: [1, 2, 3].map((lag) => {
      const { all, none } = test(runs, lag);
      need(all.of > 50 && none.of > 50, `too few cases since ${since}, last ${lag}`);
      const rnd = random(SEED + since * 10 + lag);
      const rounds = Array.from({ length: SHUFFLES }, () => test(runs.map((r) => ({ ...r, sittings: shuffled(r.sittings, rnd) })), lag));
      const share = (x) => (100 * x.hit) / x.of;
      const mean = (list) => round(list.reduce((a, b) => a + b, 0) / list.length);
      const chance = rounds.map((x) => share(x.none)).sort((a, b) => a - b);
      const low = round(chance[Math.floor(SHUFFLES * 0.025)]);
      const high = round(chance[Math.ceil(SHUFFLES * 0.975) - 1]);
      const rate = pct(none.hit, none.of);
      return {
        last: lag,
        inAll: { ...all, pct: pct(all.hit, all.of), chance: mean(rounds.map((x) => share(x.all))) },
        inNone: { ...none, pct: rate },
        chance: mean(chance),
        low,
        high,
        outside: rate > high ? "above" : rate < low ? "below" : null,
      };
    }),
  };
});

/* ---------- 2. How far do the top five topics get you? ---------- */

const MCQ = new Set(["0452-1", "0455-1", "9706-1", "9708-1", "9708-3"]);
/** The list needs this many earlier series before it is judged, and a paper this many later questions to be printed. */
const WARM_UP = 6;
const ENOUGH = 100;

const topFive = [];
for (const code of CODES) {
  const nums = [...new Set(Object.keys(papers[code]).map((pv) => pv[0]))].sort();
  for (const num of nums) {
    if (MCQ.has(`${code}-${num}`)) continue;
    const bySeries = {};
    for (const [pv, series] of Object.entries(papers[code])) if (pv[0] === num) for (const [s, qs] of Object.entries(series)) (bySeries[s] ??= []).push(...qs.map((q) => q[0]));
    const list = Object.keys(bySeries).sort(inOrder);
    let hit = 0;
    let of = 0;
    list.forEach((s, i) => {
      if (i < WARM_UP) return;
      const count = {};
      for (const earlier of list.slice(0, i)) for (const t of bySeries[earlier]) count[t] = (count[t] ?? 0) + 1;
      // Ties go to the topic that comes first in the syllabus, so the list never depends on luck.
      const five = Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b, "en", { numeric: true })).slice(0, 5);
      of += bySeries[s].length;
      hit += bySeries[s].filter((t) => five.includes(t)).length;
    });
    if (of < ENOUGH) continue;
    topFive.push({ code, paper: num, topics: new Set(list.flatMap((s) => bySeries[s])).size, hit, of, pct: pct(hit, of) });
  }
}
topFive.sort((a, b) => b.pct - a.pct);
need(topFive.length > 5, "top five table is nearly empty");

/* ---------- 3. June against November ---------- */

const pairs = [];
/** Variants 1, 2 and 3 only. The mark tables also hold a few extra rows (50, 60, 14 and so on) with no question paper to match. */
const PAPER = /^[1-9][123]$/;
const sameAsIgcse = [];
const aMark = (code, series, pv) => {
  const g = GRADES[`${code}_${series}`];
  const row = g?.[1][pv];
  const i = g ? g[0].indexOf("A") : -1;
  return row && i >= 0 && row[i + 1] > 0 ? { max: row[0], a: row[i + 1] } : null;
};
for (const key of Object.keys(GRADES)) {
  const [code, june] = key.split("_");
  if (!CODES.includes(code) || june[0] !== "s" || yearOf(june) < 2022) continue;
  const november = `w${june.slice(1)}`;
  for (const pv of Object.keys(GRADES[key][1]).filter((x) => PAPER.test(x))) {
    const s = aMark(code, june, pv);
    const w = aMark(code, november, pv);
    if (s && w && s.max === w.max) pairs.push({ code, year: yearOf(june), pv, max: s.max, june: s.a, november: w.a, gap: w.a - s.a });
  }
}
const tally = (list) => ({
  pairs: list.length,
  more: list.filter((p) => p.gap > 0).length,
  same: list.filter((p) => p.gap === 0).length,
  less: list.filter((p) => p.gap < 0).length,
  gap: round(list.reduce((n, p) => n + p.gap, 0) / list.length),
  within3: list.filter((p) => Math.abs(p.gap) <= 3).length,
  biggest: Math.max(...list.map((p) => Math.abs(p.gap))),
});
need(pairs.length > 100, "too few June and November pairs");
for (const [o, i] of [["7707", "0452"], ["2281", "0455"], ["7115", "0450"]]) {
  let same = 0;
  let of = 0;
  for (const key of Object.keys(GRADES).filter((k) => k.startsWith(`${o}_`)))
    for (const pv of Object.keys(GRADES[key][1]).filter((x) => PAPER.test(x))) {
      const a = aMark(o, key.slice(5), pv);
      const b = aMark(i, key.slice(5), pv);
      if (!a || !b || a.max !== b.max) continue;
      of++;
      if (a.a === b.a) same++;
    }
  sameAsIgcse.push({ oLevel: o, igcse: i, same, of });
}
const years = pairs.map((p) => p.year);
const juneNovember = {
  from: Math.min(...years),
  to: Math.max(...years),
  total: tally(pairs),
  /** The single biggest gap, with both marks. */
  widest: pairs.toSorted((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0],
  bySyllabus: CODES.map((code) => ({ code, ...tally(pairs.filter((p) => p.code === code)) })).filter((r) => r.pairs >= 10),
  sameAsIgcse,
};

/* ---------- The sentences on the pages say these things. If the data stops saying them, rewrite the sentences first. ---------- */

const [long, recent] = due;
need(long.tests.every((t) => !t.outside), "since 2020 a missing topic now differs from random order: rewrite predicted-papers");
need(recent.tests[0].outside === null && recent.tests[1].outside === "above" && recent.tests[2].outside === "above", "the since 2023 result has changed: rewrite 'Where it leans the other way'");
need(topFive[0].code === "9706" && topFive.at(-1).pct < 30, "the top five table has changed shape: rewrite the lines around it");
need(juneNovember.total.more > juneNovember.total.less && Math.abs(juneNovember.total.gap) < 1, "June and November have changed direction: rewrite JuneNovember.tsx and lib/findings.ts");
need(sameAsIgcse.every((x) => x.same === x.of), "an O Level A mark now differs from the IGCSE one: rewrite the note in JuneNovember.tsx");

/* ---------- Write ---------- */

const series = [...new Set(WRITTEN.flatMap(([c, pv]) => Object.keys(papers[c][pv])))].sort(inOrder);
const findings = {
  about: "Made by scripts/build-findings.mjs. Do not edit by hand.",
  lastSeries: series.at(-1),
  shuffles: SHUFFLES,
  papersTested: WRITTEN.map(([c, pv]) => `${c}/${pv}`),
  due,
  topFive,
  juneNovember,
};
writeFileSync(join(ROOT, "lib", "findings.json"), `${JSON.stringify(findings, null, 1)}\n`);

const csv = [
  ["Papers counted from", "Papers", "Papers looked back", "Topic was", "Chances to come up", "Times it came up", "Came up (%)", "Random order (%)", "Random order, usual low (%)", "Random order, usual high (%)"],
  ...due.flatMap((d) =>
    d.tests.flatMap((t) => [
      [d.since, d.papers, t.last, "in all of them", t.inAll.of, t.inAll.hit, t.inAll.pct, t.inAll.chance, "", ""],
      [d.since, d.papers, t.last, "in none of them", t.inNone.of, t.inNone.hit, t.inNone.pct, t.chance, t.low, t.high],
    ]),
  ),
  [],
  ["Syllabus", "Paper", "Topics that have come up", "Later questions", "Covered by the top five", "Covered (%)"],
  ...topFive.map((r) => [r.code, r.paper, r.topics, r.of, r.hit, r.pct]),
  [],
  [`Papers tested: ${findings.papersTested.join(" ")}`],
  ["How it was counted: https://www.hamzateaches.com/past-papers/predicted-papers"],
]
  .map((row) => row.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replaceAll('"', '""')}"` : c)).join(","))
  .join("\r\n");
mkdirSync(join(ROOT, "public", "data"), { recursive: true });
writeFileSync(join(ROOT, "public", "data", "predicted-papers-test.csv"), `${csv}\r\n`);

for (const d of due) for (const t of d.tests) console.log(`since ${d.since} (${d.papers} papers), last ${t.last}: in all ${t.inAll.hit}/${t.inAll.of} ${t.inAll.pct}% (random ${t.inAll.chance}%), in none ${t.inNone.hit}/${t.inNone.of} ${t.inNone.pct}%, random order ${t.chance}% (${t.low} to ${t.high}) ${t.outside ?? ""}`);
for (const r of topFive) console.log(`${r.code} Paper ${r.paper}: ${r.hit}/${r.of} ${r.pct}%, ${r.topics} topics`);
console.log(JSON.stringify(juneNovember, null, 1));
