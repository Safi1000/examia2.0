/**
 * Checks "Your exact paper" (lib/my-result.ts and lib/my-result-data.ts) against
 * the source: every series, variant, grade and paper row on the nine threshold
 * pages, every paper link, and the grade sums at the edges of every table.
 * Run: node scripts/check-my-result.mjs
 * No network, no database.
 */
import { createJiti } from "jiti";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const { THRESHOLDS } = await jiti.import(`${root}/lib/grade-thresholds.ts`);
const { gradeIn, markError, weightedTotal } = await jiti.import(`${root}/lib/grade-predictor.ts`);
const { paperBySlug, PAST_PAPER_SYLLABI } = await jiti.import(`${root}/lib/past-papers.ts`);
const { hasTopical } = await jiti.import(`${root}/lib/topical.ts`);
const { THRESHOLD_PAGES } = await jiti.import(`${root}/lib/threshold-pages.ts`);
const { resultData } = await jiti.import(`${root}/lib/my-result-data.ts`);
const { KNOWN_CODES } = await jiti.import(`${root}/lib/known-codes.ts`);
const M = await jiti.import(`${root}/lib/my-result.ts`);
// Read straight from the file, not through the site's own helpers.
const meta = JSON.parse(readFileSync(`${root}/lib/past-paper-meta.json`, "utf8"));

let pass = 0;
let fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return pass++;
  if (++fail <= 20) console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};

const n = { series: 0, variants: 0, papers: 0, missing: [], noPage: [], single: 0, sums: 0 };
eq("nine syllabuses", new Set(THRESHOLDS.map((t) => t.code)).size, 9);
for (const t of THRESHOLDS) {
  const level = resultData(t.code).levels.find((l) => l.q === t.qualification);
  const at = `${t.code} ${t.qualification}`;
  eq(`${at} shape`, [level.papers, level.factors, level.max], [t.papers, t.factors, t.max]);
  eq(`${at} series`, level.series.map((s) => s.name).sort(), Object.keys(t.sessions).sort());
  for (const s of level.series) {
    n.series++;
    const src = t.sessions[s.name];
    eq(`${at} ${s.name} PDF`, s.source, src.source);
    eq(`${at} ${s.name} variants`, s.variants.map((v) => v.v), Object.keys(src.variants).sort());
    if (s.variants.length === 1) n.single++;
    const [month, year] = s.name.split(" ");
    const [letters, rows] = meta.g[`${t.code}_${{ March: "m", June: "s", November: "w" }[month]}${year.slice(2)}`] ?? [[], {}];
    for (const v of s.variants) {
      n.variants++;
      const set = src.variants[v.v];
      eq(`${at} ${s.name} v${v.v}`, [v.max, v.grades], [set.max, Object.entries(set.thresholds)]);
      eq(`${at} ${s.name} v${v.v} falls`, v.grades.every(([, m], i, a) => i === 0 || a[i - 1][1] > m), true);
      t.papers.forEach((max, i) => {
        const pv = `${i + 1}${v.v}`;
        const p = v.papers.find((x) => x.pv === pv);
        if (!p) return n.missing.push(`${at} ${s.name} ${pv}`);
        n.papers++;
        const shown = [...s.letters].map((g, k) => [g, p.mins[k]]).filter(([, m]) => m !== null);
        eq(`${at} ${s.name} paper ${pv}`, [max, shown], [rows[pv][0], letters.map((g, k) => [g, rows[pv][k + 1]]).filter(([, m]) => typeof m === "number" && m >= 0)]);
        const paper = paperBySlug(t.code, `${s.base.split("/").pop()}-paper-${pv}`);
        eq(`${at} ${s.name} ${pv} link`, p.page, !!paper?.ms);
        if (!p.page) n.noPage.push(`${at} ${s.name} ${pv}`);
      });
      // Every possible total: the grade, the next grade, and the marks missing.
      for (let total = 0; total <= v.max; total++) {
        const got = M.gradeFor(v.grades, total);
        eq(`${at} ${s.name} v${v.v} total ${total}`, got.grade ?? "U", gradeIn(set, total));
        const above = Object.entries(set.thresholds).filter(([, m]) => m > total).at(-1);
        eq(`${at} ${s.name} v${v.v} gap at ${total}`, got.up, above ? { grade: above[0], short: above[1] - total } : null);
        n.sums++;
      }
      for (const share of [0, 0.35, 0.5, 0.65, 0.8, 1]) {
        const marks = t.papers.map((m) => Math.round(m * share));
        eq(`${at} weighted ${share}`, M.totalOf(level, marks), weightedTotal(t, marks));
      }
      eq(`${at} full marks fit the total`, M.totalOf(level, t.papers), v.max);
    }
  }
}

// By hand, from the June 2026 9609 tables: a named example of each part.
const biz = resultData("9609").levels[0];
const june = biz.series.find((s) => s.name === "June 2026");
const v2 = june.variants.find((v) => v.v === "2");
const col = (g) => june.letters.indexOf(g);
const mins = v2.papers.map((p) => p.mins[col("A")]);
eq("at the A on every paper nothing is singled out", M.costliestPaper(biz, june, v2, mins, "A*"), null);
eq("the paper furthest below is named", M.costliestPaper(biz, june, v2, mins.map((m, i) => (i === 2 ? m - 8 : m - 2)), "A*")?.pv, "32");
const acc = resultData("0452").levels[0];
const aj = acc.series[0];
const av = aj.variants[0];
const need = av.papers.map((p) => p.mins[aj.letters.indexOf("B")]);
eq("a scaled paper counts for more", M.costliestPaper(acc, aj, av, [need[0] - 9, need[1] - 10], "B")?.num, "1");

eq("grades in words", [["A Level", "A*"], ["A Level", "B"], ["O Level", "E"], ["AS Level", "A"]].map(([q, g]) => M.oneGrade(q, g)), ["an A*", "a B", "an E", "grade a"]);
for (const v of ["", "-1", "3.5", "41", "40", "0", "x"]) eq(`mark problem ${v}`, M.markProblem(v, 40), markError(v, 40));

// The 404 page's short list has a real page behind every link.
eq("nine codes on the 404 page", KNOWN_CODES.map((c) => c.code).sort(), THRESHOLD_PAGES.map((p) => p.code).sort());
for (const c of KNOWN_CODES) {
  const pp = PAST_PAPER_SYLLABI.find((s) => s.code === c.code);
  eq(`${c.code} links`, [c.name, c.next ?? null, c.papers, hasTopical(c.code)], [THRESHOLD_PAGES.find((p) => p.code === c.code).name, pp.next?.code ?? null, pp.slug, true]);
  eq(`${c.code} marks page`, THRESHOLD_PAGES.some((p) => p.slug === c.marks && p.code === c.code), true);
}

console.log(`${n.series} series, ${n.variants} variants, ${n.papers} paper rows, ${n.sums} totals graded. ${n.single} series with one variant.`);
console.log(`Paper rows not held: ${n.missing.length}${n.missing.length ? ` (${n.missing.slice(0, 5).join("; ")})` : ""}. Papers without a page and mark scheme: ${n.noPage.length}${n.noPage.length ? ` (${n.noPage.slice(0, 5).join("; ")})` : ""}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
