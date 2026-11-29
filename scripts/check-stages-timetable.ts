/**
 * Checks the AS Level and A2 pages ("/past-papers/<syllabus>/as-level") and the exam date pages
 * ("/tools/exam-timetable/<subject>") against the raw data: unique titles (60 or fewer) and
 * descriptions (140 to 158) across every page that shares their routes, no address clash, and
 * the counts, lowest and highest marks and dates worked out a second way.
 * Run from site/:  JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-stages-timetable.ts < /dev/null
 */
import { PAST_PAPER_SYLLABI, paperHref, papersFor, seriesHref } from "@/lib/past-papers";
import { seriesFor, seriesTitle, seriesDescription } from "@/lib/series";
import { paperNumberPages, paperNumberHref, paperNumberTitle, paperNumberDescription } from "@/lib/paper-number";
import { THRESHOLDS } from "@/lib/grade-thresholds";
import { EXAM_PAPERS } from "@/lib/exam-dates";
import { STAGES, stageData, stageDescription, stageHref, stagePages, stageTitle } from "@/lib/stage";
import { TIMETABLE_PAGES, componentCodes, daysBetween, hubTimetableDescription, hubTimetableTitle, timetableDescription, timetableForCode, timetableHref, timetableTitle } from "@/lib/exam-timetable";

const fails: string[] = [];
const ok = (cond: boolean, msg: string) => { if (!cond) fails.push(msg); };
const BANNED = /[–—·→←]|\w-\w/;

// Every title, description and address already on the shared routes.
const titles = new Map<string, string>();
const descs = new Map<string, string>();
const urls = new Set<string>();
const claim = (url: string, title: string, desc: string, mine: boolean) => {
  ok(!urls.has(url), `address used twice: ${url}`);
  urls.add(url);
  if (mine) {
    ok(title.length <= 60, `title over 60 (${title.length}): ${title}`);
    ok(desc.length >= 140 && desc.length <= 158, `description ${desc.length} characters: ${url}`);
    ok(!BANNED.test(title.replace(/May\/June|Oct\/Nov|Feb\/March/g, "")), `banned character in title: ${title}`);
    ok(!BANNED.test(desc), `banned character in description: ${desc}`);
  }
  ok(!titles.has(title), `title shared by ${url} and ${titles.get(title)}`);
  ok(!descs.has(desc), `description shared by ${url} and ${descs.get(desc)}`);
  titles.set(title, url);
  descs.set(desc, url);
};
for (const s of PAST_PAPER_SYLLABI) {
  for (const p of papersFor(s.code)) urls.add(paperHref(s.slug, p));
  for (const x of seriesFor(s)) claim(seriesHref(s.slug, x), seriesTitle(s, x), seriesDescription(s, x), false);
}
for (const { s, num } of paperNumberPages()) claim(paperNumberHref(s.slug, num), paperNumberTitle(s, num), paperNumberDescription(s, num), false);

// Stage pages.
const pages = stagePages();
ok(pages.length === 6, `expected 6 stage pages, found ${pages.length}`);
for (const { s, stage } of pages) {
  const d = stageData(s, stage);
  const url = stageHref(s.slug, stage);
  claim(url, stageTitle(s, stage), stageDescription(s, stage), true);
  // Papers counted straight from the paper list.
  const raw = papersFor(s.code).filter((p) => stage.nums.includes(p.pv.slice(0, -1)));
  ok(raw.length === d.papers.length && raw.length > 0, `${url}: ${d.papers.length} papers, raw list has ${raw.length}`);
  ok(d.numbers.reduce((n, x) => n + x.papers.length, 0) === raw.length, `${url}: paper numbers do not add up`);
  ok(d.series.reduce((n, g) => n + g.groups.reduce((m, x) => m + x.papers.length, 0), 0) === raw.length, `${url}: series rows do not add up`);
  ok(new Set(raw.map((p) => `${p.session.s}${p.session.y}`)).size === d.series.length, `${url}: series count`);
  // Overall thresholds read a second way, straight from the table file.
  const t = THRESHOLDS.find((x) => x.code === s.code && x.qualification === stage.qualification);
  ok(!!t && !!d.overall, `${url}: no overall thresholds`);
  if (t && d.overall) {
    const top = stage.qualification === "AS Level" ? "A" : "A*";
    const all = Object.values(t.sessions).flatMap((x) => Object.values(x.variants).map((v) => v.thresholds[top]));
    ok(all.length === d.overall.marks.length, `${url}: ${d.overall.marks.length} threshold tables, file has ${all.length}`);
    ok(Math.min(...all) === d.overall.low[0].mark && Math.max(...all) === d.overall.high[0].mark, `${url}: lowest or highest total is wrong`);
    ok(d.overall.marks.every((m) => m.max === t.max), `${url}: a table is not out of ${t.max}`);
    ok(d.overall.key === top, `${url}: top grade ${d.overall.key}`);
  }
  // Exam dates: this stage's rows of the timetable, and nothing else.
  const rows = EXAM_PAPERS.filter((p) => p.subject === s.subject && p.codes.includes(s.code) && stage.nums.includes(String(p.paper)));
  ok(rows.length === d.exams.length && rows.every((r) => d.exams.includes(r)), `${url}: exam rows`);
  if (d.topics) ok(d.topics.rows.every((r) => r.q === r.by.reduce((n, b) => n + b.q, 0)) && d.topics.rows.every((r, i, a) => i === 0 || a[i - 1].q >= r.q), `${url}: topic counts or order`);
  if (d.report) ok(d.report.sections.every((x) => x.sec.variants.every((v) => stage.nums.includes(v.slice(0, -1)))), `${url}: report section from another stage`);
}
ok(STAGES.flatMap((x) => x.nums).sort().join("") === "1234", "stages do not cover Papers 1 to 4 once each");

// Exam date pages.
claim("/tools/exam-timetable", hubTimetableTitle(), hubTimetableDescription(), true);
const seen = new Set<object>();
for (const p of TIMETABLE_PAGES) {
  const url = timetableHref(p);
  claim(url, timetableTitle(p), timetableDescription(p), true);
  ok(p.papers.every((x, i, a) => i === 0 || a[i - 1].date <= x.date), `${url}: not in date order`);
  ok(p.papers.every((x) => componentCodes(x).every((c) => /^\d{4}\/\d{2}$/.test(c) && p.codes.includes(c.split("/")[0]))), `${url}: a component code does not belong to ${p.codes}`);
  ok(p.groups.reduce((n, g) => n + g.papers.length, 0) === p.papers.length, `${url}: groups do not add up`);
  for (const g of p.groups) if (g.papers.length > 1) ok(g.spanDays === daysBetween(g.papers[0].date, g.papers.at(-1)!.date) && g.spanDays > 0, `${url}: gap`);
  ok(p.practice.length === p.codes.length, `${url}: ${p.codes.length} codes, ${p.practice.length} past paper libraries`);
  for (const c of p.codes) ok(timetableForCode(c) === p, `${url}: code ${c} does not find its page`);
  for (const x of p.papers) { ok(!seen.has(x), `${url}: a paper is on two pages`); seen.add(x); }
}
ok(seen.size === EXAM_PAPERS.length, `${seen.size} of ${EXAM_PAPERS.length} timetable rows are on a page`);
for (const s of PAST_PAPER_SYLLABI) ok(!!timetableForCode(s.code), `${s.code} has no exam date page`);

console.log(`${pages.length} stage pages, ${TIMETABLE_PAGES.length + 1} exam date pages, ${urls.size} addresses checked.`);
if (fails.length) { console.log(`${fails.length} problem(s):`); for (const f of fails) console.log("  " + f); process.exit(1); }
console.log("All checks passed.");
