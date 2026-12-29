/**
 * Runs real searches through lib/search-match.ts on the site's own lists and
 * checks the first address each one gives.
 * Run: node scripts/check-search.mjs (add --show to print the first rows of each,
 * or "words to try" to look at any search).
 */
import { createJiti } from "jiti";
import { register } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

// An article is needed only for its details, so its file is read as that one object.
register(
  "data:text/javascript," +
    encodeURIComponent(`import { readFileSync } from "node:fs";
export async function load(url, context, next) {
  if (!url.endsWith(".mdx")) return next(url, context);
  return { format: "module", shortCircuit: true, source: readFileSync(new URL(url), "utf8").match(/^export const meta[\\s\\S]*?\\n};?\\n/)[0] };
}`),
);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const { siteRows } = await jiti.import(`${root}/lib/site-search.ts`);
const { searchRows } = await jiti.import(`${root}/lib/past-papers.ts`);
const { search, matchPapers } = await jiti.import(`${root}/lib/search-match.ts`);
const site = await siteRows();
const papers = searchRows();
const DAY = "2026-12-29";

/** The first thing a visitor sees for a search. */
const first = (f) => {
  if (f.best) return f.best.r.u;
  const g = f.order[0];
  return g === "papers" ? f.papers[0].u : f.hits.find((h) => h.r.k === g)?.r.u;
};
/** Every address on screen before "Show all" is tapped, in order. */
const seen = (f) => [...(f.best ? [f.best.r.u] : []), ...f.order.flatMap((g) => (g === "papers" ? f.papers.slice(0, 4).map((r) => r.u) : f.hits.filter((h) => h.r.k === g).slice(0, 4).map((h) => h.r.u)))];

const PK = "/private-candidates/pakistan";
/** The 47 searches: [typed, the address that must come first (text it starts with, or a pattern), whether an answer must show]. */
const WANT = [
  // Every search the review of 29 December 2026 found empty or wrong.
  ["9609 threshold 2026", "/grade-thresholds/a-level-business-9609", true],
  ["9609 june 2026 threshold", "/grade-thresholds/a-level-business-9609", true],
  ["grade boundaries 2026", "/grade-thresholds"],
  ["grade boundaries 9609", "/grade-thresholds/a-level-business-9609", true],
  ["fees", PK, true],
  ["o level paper fees in pakistan 2027", PK, true],
  ["private candidate", PK],
  ["registration", PK],
  ["british council", PK],
  ["results day", "/results-day", true],
  ["january results", "/results-day", true],
  ["retake", "/results-day"],
  ["key terms", "/key-terms"],
  ["definitions", "/key-terms"],
  ["worked solutions", /\/question-\d+$/],
  ["economics notes", "/blog/"],
  ["tuition", "/online-classes"],
  ["online class", "/online-classes"],
  ["elasticty", /elasticity/],
  ["a level business", /9609|a-level-business/],
  ["business a level paper 3", /9609.*paper-3/],
  // The searches the pages themselves offer.
  ["0452 ratios", /0452.*ratio|ratio/],
  ["7707 ratios", /7707.*ratio|ratio/],
  ["inflation", /inflation/],
  ["bank reconciliation", /bank-reconciliation/],
  ["marketing mix", /marketing-mix/],
  ["9708 paper 4", /9708\/paper-4/],
  ["0452/22/M/J/25", "/past-papers/igcse-accounting-0452/may-june-2025-paper-22"],
  ["7707 june 2025 paper 2", /o-level-accounting-7707\/may-june-2025-paper-2/],
  // Other ways students and parents say the same things.
  ["2281_s25_qp_12", "/past-papers/o-level-economics-2281/may-june-2025-paper-12"],
  ["7707", "/past-papers/o-level-accounting-7707"],
  ["7081 past papers", "/past-papers/o-level-business-studies-7115"],
  ["igcse accounting past papers", "/past-papers/igcse-accounting-0452"],
  ["o level economics topical", /2281\/topics/],
  ["economics june 2024 paper 2", /may-june-2024-paper-2/],
  ["9706 june 2026", /9706\/may-june-2026/],
  ["9706 mark scheme", "/past-papers/a-level-accounting-9706"],
  ["date sheet 2027", "/tools/exam-timetable"],
  ["9708 exam dates", "/tools/exam-timetable/a-level-economics-9708", true],
  ["accounting formula sheet", "/tools/formula-sheet"],
  ["break-even calculator", "/tools/break-even-calculator"],
  ["demand and supply diagram", /diagram|demand|supply/],
  ["grade predictor", "/tools/grade-predictor"],
  ["7115 syllabus", "/syllabus/o-level-business-7081"],
  ["opportunity cost definition", "/key-terms/opportunity-cost"],
  ["remark", "/results-day"],
  ["how many past papers should i do", "/questions/how-many-past-papers-should-i-do"],
];

const show = (q, f = search(site, papers, q, DAY)) => {
  console.log(`\n"${q}"${f.closest ? "  (closest)" : ""}${f.best ? `\n  ANSWER ${f.best.r.t}: ${f.best.answer}` : ""}`);
  for (const g of f.order) {
    if (g === "papers") console.log(`  [papers ${f.papers.length}] ${f.papers.slice(0, 3).map((r) => r.c).join("  ")}`);
    else {
      const h = f.hits.filter((x) => x.r.k === g);
      console.log(`  [${g} ${h.length}] ${h.slice(0, 4).map((x) => `${x.points} ${x.r.t}`).join("  |  ")}`);
    }
  }
};

const args = process.argv.slice(2);
const typed = args.filter((a) => a !== "--show");
if (typed.length) {
  typed.forEach((q) => show(q));
  process.exit(0);
}

let bad = 0;
const check = (name, ok, more = "") => {
  if (!ok) {
    bad++;
    console.log(`FAIL ${name} ${more}`);
  }
};
for (const [q, want, answer] of WANT) {
  const f = search(site, papers, q, DAY);
  const got = first(f) ?? "nothing";
  check(`"${q}"`, typeof want === "string" ? (want.endsWith("/") ? got.startsWith(want) : got === want) : want.test(got), `gave ${got}`);
  check(`"${q}" answer`, !!f.best === !!answer, f.best ? "shows an answer it should not" : answer ? "shows no answer" : "");
  if (args.includes("--show")) show(q, f);
}
check("47 searches", WANT.length === 47, String(WANT.length));
const biz = seen(search(site, papers, "a level business", DAY)).slice(0, 5);
check('"a level business" keeps O Level and IGCSE out', !biz.some((u) => /7115|0450|7081|0264|o-level|igcse/.test(u)), biz.join(" "));
const exact = search(site, papers, "7707 june 2025 paper 2", DAY);
check('"7707 june 2025 paper 2" gives only those papers', !exact.hits.length && !exact.best && exact.papers.length > 0 && exact.papers.every((r) => /^7707\/2\d\/M\/J\/25$/.test(r.c)));
check("nonsense gives nothing", !search(site, papers, "zzqxv", DAY).order.length);
const on = (q, day) => search(site, papers, q, day).best?.answer ?? null;
check("the deadline answer moves on after 4 February", /Late entry/.test(on("fees", "2027-02-05") ?? "") && on("fees", "2027-03-18") === null);
check("the results answer moves on", /14 January/.test(on("results day", "2027-01-08") ?? "") && on("results day", "2027-01-15") === null);
check("every address is listed once", new Set(site.map((r) => r.u)).size === site.length);
check("no odd marks in what is shown", !site.some((r) => /[\u2013\u2014\u00b7\u2192]/.test(r.s + (r.a ?? []).join(" "))));
for (const q of ["2281/12/M/J/25", "economics may june 2024 paper 2", "0455 variant 2 2023", "2281_s25"]) check(`paper box "${q}"`, matchPapers(papers, q).length > 0);

const size = JSON.stringify(site).length;
console.log(`${bad ? `${bad} FAILED` : "All searches pass"}. ${site.length} rows, ${Math.round(size / 1000)} KB before compression.`);
process.exit(bad ? 1 : 0);
