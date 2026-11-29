/**
 * Checks every paper number page ("/past-papers/<syllabus>/paper-3") against the raw paper data:
 * unique titles (60 or fewer) and descriptions (140 to 158), no address clash with a paper,
 * series or fixed page, and the counts, lowest and highest marks worked out a second way.
 * Run from site/:  JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-paper-numbers.ts < /dev/null
 */
import { PAST_PAPER_SYLLABI, paperHref, papersFor, seriesHref, thresholdsFor, sessionKey } from "@/lib/past-papers";
import { seriesFor, seriesTitle, seriesDescription } from "@/lib/series";
import { paperNumberPages, paperNumberData, paperNumberHref, paperNumberTitle, paperNumberDescription, paperNumberBySlug } from "@/lib/paper-number";
import { EXAMINER_REPORTS } from "@/lib/examiner-reports";
import { paperDescription } from "@/lib/paper-seo";

const fails: string[] = [];
const ok = (cond: boolean, msg: string) => { if (!cond) fails.push(msg); };
const pages = paperNumberPages();
const titles = new Map<string, string>();
const descs = new Map<string, string>();
const urls = new Set<string>();

// Every other address under /past-papers/<syllabus>/<x>, and every other title and description on those pages.
const taken = new Set<string>();
const otherTitles = new Set<string>();
const otherDescs = new Set<string>();
for (const s of PAST_PAPER_SYLLABI) {
  for (const p of papersFor(s.code)) { taken.add(paperHref(s.slug, p)); otherDescs.add(paperDescription(s, p)); }
  for (const x of seriesFor(s)) { taken.add(seriesHref(s.slug, x)); otherTitles.add(seriesTitle(s, x)); otherDescs.add(seriesDescription(s, x)); }
  for (const fixed of ["topics", "examiner-report", "most-repeated-topics"]) taken.add(`/past-papers/${s.slug}/${fixed}`);
}

for (const { s, num } of pages) {
  const url = paperNumberHref(s.slug, num);
  const t = paperNumberTitle(s, num);
  const de = paperNumberDescription(s, num);
  const d = paperNumberData(s, num);
  ok(!urls.has(url), `duplicate address ${url}`); urls.add(url);
  ok(!taken.has(url), `address clashes with a paper, series or fixed page: ${url}`);
  ok(paperNumberBySlug(s, `paper-${num}`) === num, `slug does not resolve: ${url}`);
  ok(t.length <= 60, `title too long (${t.length}): ${t}`);
  ok(!titles.has(t) && !otherTitles.has(t), `duplicate title: ${t}`); titles.set(t, url);
  ok(de.length >= 140 && de.length <= 158, `description out of range (${de.length}): ${de}`);
  ok(!descs.has(de) && !otherDescs.has(de), `duplicate description: ${de}`); descs.set(de, url);
  ok(!/[·–—→−]/.test(t + de), `banned character in title or description: ${url}`);

  // Figures against the raw data, counted a second way.
  const all = papersFor(s.code).filter((p) => p.pv.slice(0, -1) === num);
  ok(all.length === d.papers.length && all.length > 0, `paper count mismatch ${url}`);
  ok(new Set(all.map((p) => sessionKey(p.session))).size === d.series.length, `series count mismatch ${url}`);
  const shares = all.map((p) => { const th = thresholdsFor(p)!; const a = th.grades.find(([g]) => g === d.grade)!; return { p, a: a[1], max: th.max }; });
  ok(shares.length === d.marks.length, `mark rows mismatch ${url}`);
  const newestMax = shares[0].max;
  const cur = shares.filter((x) => x.max === newestMax);
  const lo = Math.min(...cur.map((x) => x.a)), hi = Math.max(...cur.map((x) => x.a));
  ok(d.counted === cur.length && d.total === newestMax, `compared count mismatch ${url}`);
  ok(d.low.every((r) => r.mark === lo && r.t.max === newestMax) && d.low.length === cur.filter((x) => x.a === lo).length, `lowest mismatch ${url}`);
  ok(d.high.every((r) => r.mark === hi && r.t.max === newestMax) && d.high.length === cur.filter((x) => x.a === hi).length, `highest mismatch ${url}`);
  ok((new Set(shares.map((x) => x.max)).size === 1) === (d.sameTotal !== null), `total flag mismatch ${url}`);
  ok(d.grade === "A", `top grade is not A: ${url}`);
  ok(d.sameTotal !== null || d.change !== null, `mixed totals without a clean change note: ${url}`);
  if (d.change) { const key = (x: { y: number; s: string }) => x.y * 10 + "msw".indexOf(x.s);
    for (const p of all.filter((p) => p.minutes && p.marks)) ok((key(p.session) >= key(d.change.from)) === (p.minutes === d.minutes && p.marks === d.total), `format change not clean ${url} ${p.key}`); }
  for (const { r, sections } of d.reports) for (const { sec } of sections) ok(sec.num === num && sec.mistakes.length > 0, `report section mismatch ${url} ${r.series}`);
  ok(d.reports.length === EXAMINER_REPORTS.filter((r) => r.code === s.code && r.papers.some((x) => x.num === num)).length, `report count mismatch ${url}`);
  if (d.topics) for (const row of d.topics.rows) ok(row.series <= d.topics.series && row.q > 0, `topic row mismatch ${url}`);
  ok(!!d.topics === !((["9706", "9609"].includes(s.code) && ["3", "4"].includes(num)) || (s.code === "9708" && num === "4")), `topic coverage not as expected ${url}`);
  console.log(`${url}\n  T(${t.length}) ${t}\n  D(${de.length}) ${de}\n  papers=${d.papers.length} series=${d.series.length} low=${d.low[0].mark}/${d.low[0].t.max}x${d.low.length} high=${d.high[0].mark}/${d.high[0].t.max}x${d.high.length} change=${d.change ? `${sessionKey(d.change.from)} was ${d.change.minutes}min/${d.change.total}` : "none"} topics=${d.topics ? `${d.topics.all} (${d.topics.questions}q/${d.topics.series}s)` : "none"} reports=${d.reports.length}`);
}
console.log(`\n${pages.length} pages. ${fails.length ? "FAILED:\n" + fails.join("\n") : "All checks passed."}`);
process.exit(fails.length ? 1 : 0);
