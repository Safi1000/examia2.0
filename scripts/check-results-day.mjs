/**
 * Checks the results day page's rules (app/results-day/rules.ts): which results
 * are still to come, when a remark and an entry are open, late or closed, the
 * months left in the plan, the typed message, and that the exam dates agree with
 * lib/exam-dates.ts and lib/grade-thresholds.ts.
 * Run: node scripts/check-results-day.mjs
 * Pure rules only: no network, no database.
 */
import { createJiti } from "jiti";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const R = await jiti.import(`${root}/app/results-day/rules.ts`);
const { EXAM_PAPERS } = await jiti.import(`${root}/lib/exam-dates.ts`);
const { NEXT_SESSION } = await jiti.import(`${root}/lib/grade-thresholds.ts`);
const { isPublicPath } = await jiti.import(`${root}/lib/public-paths.ts`);
const { THRESHOLD_PAGES, pendingOf } = await jiti.import(`${root}/lib/threshold-pages.ts`);
const { RESULTS_ROW, isStudyPath, showResultsRow } = await jiti.import(`${root}/lib/study-paths.ts`);
const { withSource } = await jiti.import(`${root}/lib/wa-source.ts`);

let pass = 0;
let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
  }
};
const on = (day) => {
  const t = R.todayOn(day);
  return [t.waiting, t.remarkOpen, t.entries];
};

eq("before both results", on("2026-12-25"), ["both", true, "open"]);
eq("the day before A Level", on("2027-01-06"), ["both", true, "open"]);
eq("A Level day", on("2027-01-07"), ["o-level", true, "open"]);
eq("the day before O Level", on("2027-01-13"), ["o-level", true, "open"]);
eq("O Level day", on("2027-01-14"), ["none", true, "open"]);
eq("last entry day", on("2027-02-21"), ["none", true, "open"]);
eq("late entries begin", on("2027-02-22"), ["none", true, "late"]);
eq("last remark day", on("2027-02-26"), ["none", true, "late"]);
eq("remark closed", on("2027-02-27"), ["none", false, "late"]);
eq("last late entry day", on("2027-04-17"), ["none", false, "late"]);
eq("entries closed", on("2027-04-18"), ["none", false, "closed"]);
// The page tells a family not to wait for a remark before entering: that line shows only while a remark is open.
eq("entry is always still possible while a remark is open", R.DATES.remark <= R.DATES.lateEntries, true);

// On a results day the page waits for 11 in the morning in Pakistan (06:00 in London).
const clock = (iso) => {
  const now = new Date(iso);
  const t = R.todayOn(R.dayInPakistan(now), R.resultsDayNow(now));
  return [t.waiting, t.allOut];
};
eq("6 January, evening", clock("2027-01-06T15:00:00Z"), ["both", false]);
eq("7 January, 10:59 in Pakistan", clock("2027-01-07T05:59:00Z"), ["both", false]);
eq("7 January, 11:00 in Pakistan", clock("2027-01-07T06:00:00Z"), ["o-level", false]);
eq("13 January", clock("2027-01-13T12:00:00Z"), ["o-level", false]);
eq("14 January, 10:59 in Pakistan", clock("2027-01-14T05:59:00Z"), ["o-level", false]);
eq("14 January, 11:00 in Pakistan", clock("2027-01-14T06:00:00Z"), ["none", true]);
eq("26 February", clock("2027-02-26T12:00:00Z"), ["none", true]);
eq("28 February is the last day of the news line", clock("2027-02-28T12:00:00Z"), ["none", true]);
eq("1 March: the news line is gone", clock("2027-03-01T00:00:00Z"), ["none", false]);

// The menu row: first results day to the last remark day.
eq("the menu row has the page's own days", RESULTS_ROW, { from: R.DATES.resultsALevel, until: R.DATES.remark });
eq("the menu row", ["2027-01-06T12:00:00Z", "2027-01-07T06:00:00Z", "2027-01-14T12:00:00Z", "2027-02-26T12:00:00Z", "2027-02-27T12:00:00Z", "2027-03-01T12:00:00Z"].map((t) => showResultsRow(new Date(t))), [false, true, true, true, false, false]);
eq("study pages", ["/", "/online-classes", "/grade-thresholds", "/grade-thresholds/a-level-business-9609", "/results-day", "/blog/x", "/toolsmith"].map(isStudyPath), [false, false, true, true, true, true, false]);

// The threshold pages never say "not out yet" once the results are out.
if (NEXT_SESSION?.name === R.DATES.series)
  for (const p of THRESHOLD_PAGES) {
    const first = p.level === "AS and A Level" ? R.DATES.resultsALevel : R.DATES.resultsOLevel;
    const before = new Date(Date.parse(first) - 864e5).toISOString().slice(0, 10);
    if (p.syllabuses.every((s) => s.sessions[NEXT_SESSION.name])) eq(`${p.code} table is held, so no note`, pendingOf(p, first), null);
    else eq(`${p.code} note the day before, the day itself, and in March`, [before, first, "2027-03-01"].map((d) => pendingOf(p, d).out), [false, true, true]);
  }

const months = (day) => R.planFrom(day).map((m) => m.name);
eq("whole plan in December", months("2026-12-25"), ["January", "February", "March", "April"]);
eq("whole plan on 31 January", months("2027-01-31").length, 4);
eq("January drops off on 1 February", months("2027-02-01"), ["February", "March", "April"]);
eq("no months left in May", months("2027-05-01"), []);

eq("weekday words", R.dayWords("2027-01-07", { weekday: true, year: true }), "Thursday 7 January 2027");
eq("second results day is a Thursday", R.dayWords("2027-01-14", { weekday: true }), "Thursday 14 January");
eq("short words", R.dayWords("2027-02-21"), "21 February");
eq("late evening in London is the next day in Pakistan", R.dayInPakistan(new Date("2027-01-06T20:00:00Z")), "2027-01-07");
eq("before midnight in Pakistan", R.dayInPakistan(new Date("2027-01-06T18:59:00Z")), "2027-01-06");
eq("month end turns at midnight in Pakistan", ["2027-01-31T18:59:59Z", "2027-01-31T19:00:00Z"].map((t) => R.dayInPakistan(new Date(t))), ["2027-01-31", "2027-02-01"]);
eq("the last remark day lasts until midnight in Pakistan", ["2027-02-26T18:59:59Z", "2027-02-26T19:00:00Z"].map((t) => R.todayOn(R.dayInPakistan(new Date(t))).remarkOpen), [true, false]);

const days = EXAM_PAPERS.map((p) => p.date).sort();
eq("every paper is inside the exam period", days[0] >= R.DATES.examsStart && days.at(-1) <= R.DATES.examsEnd, true);
if (NEXT_SESSION?.name === "November 2026") {
  const plain = (d) => R.dayWords(d, { year: true });
  eq("A Level day agrees with the thresholds pages", NEXT_SESSION.resultsDay["A Level"], plain(R.DATES.resultsALevel));
  eq("O Level day agrees with the thresholds pages", NEXT_SESSION.resultsDay["O Level"], plain(R.DATES.resultsOLevel));
}

eq("the page is public", isPublicPath("/results-day"), true);
eq("a student's own result stays private", isPublicPath("/results/abc"), false);

const link = `https://wa.me/923000000000?text=${encodeURIComponent(R.MESSAGE)}`;
const line = "I found you on Google.";
const once = withSource(link, line, "923000000000");
eq("the typed message survives the tap", new URL(once).searchParams.get("text"), `${R.MESSAGE}\n\n${line}`);
eq("pressing twice adds the line once", withSource(once, line, "923000000000"), once);

eq("every source is official", R.SOURCES.every((s) => /^https:\/\/www\.(cambridgeinternational\.org|britishcouncil\.pk)\//.test(s.href)), true);

// A private candidate in Pakistan: the British Council closes before Cambridge does.
const priv = (day) => R.todayOn(day).privateEntries;
eq("private entry in January", priv("2027-01-07"), "open");
eq("private entry on its last normal day", priv("2027-02-04"), "open");
eq("private late entry", [priv("2027-02-05"), priv("2027-03-17")], ["late", "late"]);
eq("private entry closed", priv("2027-03-18"), "closed");
const candidate = readFileSync(`${root}/app/private-candidates/pakistan/page.tsx`, "utf8");
eq("the private candidate page gives the same days", [R.DATES.privatePakistan, R.DATES.privatePakistanLate].every((d) => candidate.includes(R.dayWords(d, { weekday: true, year: true }))), true);

// The words: nothing banned, and no date typed into the page by hand.
const page = readFileSync(`${root}/app/results-day/page.tsx`, "utf8");
const check = readFileSync(`${root}/components/study/ResultsCheck.tsx`, "utf8") + readFileSync(`${root}/components/study/YourResult.tsx`, "utf8");
const seen = page.slice(page.indexOf("const datesPart")) + check.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "") + JSON.stringify(R.PLAN) + R.MESSAGE;
for (const [name, re] of [
  ["dashes, dots or arrows", /[\u2013\u2014\u00b7\u2192]/],
  ["we, us or our", /\b(we|us|our|ours)\b/i],
  ["fees, seats, trial, tuition", /\b(fees?|seats?|trial|tuition|guaranteed?)\b/i],
  ["day typed by hand", /\b\d{1,2} (January|February|March|April)\b/],
])
  eq(`no ${name}`, re.exec(seen)?.[0] ?? null, null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
