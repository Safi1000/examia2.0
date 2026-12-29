/**
 * One small list of everything a visitor can search for besides the papers
 * themselves (those have their own list, /past-papers/search.json). Server only;
 * built once at deploy by /search.json. The matching rules live in
 * lib/search-match.ts, which also knows the words every kind of page answers to,
 * so `w` holds only what the title, the small line and the kind do not say.
 */
import { DATES, dayWords } from "@/app/results-day/rules";
import { ASKED_QUESTIONS, askedPath } from "@/lib/asked-questions";
import { allArticles } from "@/lib/blog";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { TIMETABLE_PAGES, dateLong, dateShort, timetableHref } from "@/lib/exam-timetable";
import { KEY_TERMS } from "@/lib/key-terms";
import { paperNumberHref, paperNumberPages } from "@/lib/paper-number";
import { PAST_PAPER_SYLLABI, YEAR_RANGE, cieCode, paperNumbers, seriesHref, sessionLabel } from "@/lib/past-papers";
import { QUESTION_PAGES, questionHref } from "@/lib/question-pages";
import { seriesFor } from "@/lib/series";
import { stageHref, stageName, stagePages, stagePapers } from "@/lib/stage";
import { LEVEL_PAGES, levelPath } from "@/lib/subjects";
import { SYLLABI } from "@/lib/syllabus";
import { THRESHOLD_PAGES, gradeShown, gradesOf, rank, sessionsOf, spread, type ThresholdPage } from "@/lib/threshold-pages";
import { hasTopical, topicalFor } from "@/lib/topical";

export type SiteKind =
  | "Article"
  | "Questions by topic"
  | "Most repeated topics"
  | "Grade thresholds"
  | "Syllabus"
  | "Tool"
  | "Guide"
  | "Key term"
  | "Exam dates"
  | "Question"
  | "Past papers"
  | "Worked solution"
  | "Page";

export interface SiteRow {
  /** URL */
  u: string;
  /** Title shown */
  t: string;
  /** Small line under the title */
  s: string;
  k: SiteKind;
  /** More words to match, beyond the title, the small line and the kind. */
  w: string;
  /** The one exam series the page is about: "June 2025". It shows only when that series is asked for. */
  y?: string;
  /** The answer itself, shown before the page is opened: [last day it is true ("" for always), words]. The first one still true is used. */
  a?: Array<[string, string]>;
}

const ALL_CODES = "0452 7707 0455 2281 0264 7081 9706 9708 9609";

const TOOLS: Array<{ u: string; t: string; s: string; w: string }> = [
  { u: "/past-papers/examiner-reports", t: "Examiner reports", s: "Common mistakes by paper, every syllabus", w: `er ${ALL_CODES}` },
  { u: "/syllabus/edexcel", t: "Edexcel syllabus guides", s: "International GCSE and IAL Accounting, Business, Economics", w: "edexcel pearson international gcse ial 4ac1 4bs1 4ec1 yac11 ybs11 yec11" },
  { u: "/tools/grade-predictor", t: "Grade predictor", s: "Your marks as a Cambridge grade", w: "grade predictor marks boundaries calculator" },
  { u: "/tools/formula-sheet", t: "Formula sheets", s: "Every formula for your syllabus, free to print", w: `accounting business economics ratios list equations ${ALL_CODES}` },
  { u: "/tools/economics-diagrams", t: "Economics diagrams", s: "Every diagram to draw for 0455, 2281 and AS and A Level 9708", w: "economics diagrams diagram ppc demand supply elasticity maximum minimum price tax subsidy wage costs ad as aggregate buffer stock consumer producer surplus externalities monopoly monopsony perfect competition kinked phillips laffer lorenz kuznets j curve indifference 0455 2281 9708 draw" },
  { u: "/tools/ratio-calculator", t: "Ratio calculator", s: "Every IGCSE and O Level accounting ratio", w: "formula 0452 7707 current margin" },
  { u: "/tools/depreciation-calculator", t: "Depreciation calculator", s: "Straight line and reducing balance", w: "accounting 0452 7707 9706" },
  { u: "/tools/break-even-calculator", t: "Break even calculator", s: "Break even output and margin of safety", w: "contribution business 0264 7081 9609" },
  { u: "/tools/investment-appraisal-calculator", t: "Investment appraisal calculator", s: "Payback, ARR and NPV", w: "business accounting 9609 9706" },
  { u: "/tools/elasticity-calculator", t: "Elasticity calculator", s: "PED, YED and XED", w: "price income cross economics 0455 2281 9708" },
  { u: "/tools/past-paper-mcq", t: "Past paper MCQ checker", s: "Mark your multiple choice answers", w: "mcq multiple choice checker answers paper 1 marking" },
  { u: "/tools/exam-countdown", t: "Exam countdown", s: "Days to your paper", w: "timetable date" },
  { u: "/tools/accounting-formats", t: "Accounting formats", s: "Every layout for 0452 and 7707, filled in and free to print", w: "igcse o level statement of financial position income statement ledger balance sheet template proforma" },
  { u: "/losing-marks", t: "Where am I losing marks?", s: "Ten past paper questions that find your two weakest topics", w: "check test quiz weak topics" },
  { u: "/tools/revision-planner", t: "Revision planner", s: "A weekly plan up to your exam", w: "revision planner plan timetable study schedule" },
];

const levelWords = (level: string) => (level === "AS and A Level" ? "a level as level a2" : level);
/** ". The code is 7081 from 2027", for the two Business syllabuses that get a new code. */
const now = (code: string) => {
  const next = PAST_PAPER_SYLLABI.find((s) => s.code === code)?.next;
  return next ? `. The code is ${next.code} from ${next.from}` : "";
};
const listed = (xs: string[]) => xs.join(" and ");

/** "June 2026: A* from 153 to 157 out of 200." for the newest table held. A Level comes before AS Level. */
function marksAnswer(p: ThresholdPage): string | null {
  const sets = [...p.syllabuses].sort((a, b) => rank(a.qualification) - rank(b.qualification));
  const parts = sets.flatMap((x) => {
    const session = sessionsOf(x)[0];
    const grade = gradesOf(x)[0];
    const m = session && grade ? spread(x, session, grade) : null;
    if (!m) return [];
    const range = m.low.min === m.high.min ? `${m.low.min}` : `${m.low.min} to ${m.high.min}`;
    return [{ session, text: `${sets.length > 1 ? `${x.qualification} ` : ""}${gradeShown(x.qualification, grade)} needed ${range} out of ${m.low.max}` }];
  });
  if (!parts.length || parts.some((x) => x.session !== parts[0].session)) return null;
  return `${parts[0].session}: ${parts.map((x) => x.text).join(". ")}.`;
}

/** Pages with no list of their own to come from. */
const PAGES: SiteRow[] = [
  {
    u: "/results-day",
    t: "Results day",
    s: "What to do with your result: remark, resit or move on",
    k: "Guide",
    w: `january results release date come out grade remark resit certificate failed november ${DATES.series}`,
    a: [
      [DATES.resultsALevel, `AS and A Level: ${dayWords(DATES.resultsALevel)}. O Level and IGCSE: ${dayWords(DATES.resultsOLevel)}.`],
      [DATES.resultsOLevel, `O Level and IGCSE: ${dayWords(DATES.resultsOLevel, { weekday: true })}. AS and A Level results are out.`],
    ],
  },
  {
    u: "/private-candidates/pakistan",
    t: "Private candidates in Pakistan: dates, fees and how to register",
    s: "O Level, IGCSE and A Level with the British Council",
    k: "Guide",
    w: "paper exam registration deadline last date entry srs without a school self study ibcc equivalence statement of entry venue late rupees pkr edexcel oxfordaqa",
    a: [
      [DATES.privatePakistan, `Cambridge deadline for ${EXAM_SERIES.name}: ${dayWords(DATES.privatePakistan, { year: true })}. Fees are shown when you register.`],
      [DATES.privatePakistanLate, `Late entry for ${EXAM_SERIES.name} is open until ${dayWords(DATES.privatePakistanLate, { year: true })} and costs more. Fees are shown when you register.`],
    ],
  },
  { u: "/private-candidates/uae", t: "Private candidates in the UAE: how to register", s: "IGCSE and A Level with the British Council", k: "Guide", w: "dubai abu dhabi sharjah fees paper exam registration deadline entry without a school emirates" },
  { u: "/private-candidates/saudi-arabia", t: "Private candidates in Saudi Arabia: how to register", s: "IGCSE and A Level with the British Council", k: "Guide", w: "riyadh jeddah khobar ksa fees paper exam registration deadline entry without a school" },
  { u: "/past-papers", t: "Past papers", s: `Every O Level, IGCSE and A Level paper, ${YEAR_RANGE}`, k: "Past papers", w: `mark scheme insert accounting business economics ${ALL_CODES}` },
  { u: "/past-papers/topics", t: "Past paper questions by topic", s: "Pick a syllabus, then a topic", k: "Questions by topic", w: `accounting business economics chapter ${ALL_CODES}` },
  { u: "/past-papers/search", t: "Search inside every past paper", s: "Find any word in the real questions", k: "Past papers", w: "keyword text" },
  { u: "/past-papers/2027-changes", t: "What changed for 2027", s: "New syllabuses, new Business codes and the old papers", k: "Guide", w: "syllabus change new old removed added 0264 0450 7081 7115 0452 7707 0455 2281 specimen" },
  { u: "/past-papers/predicted-papers", t: "Are predicted papers accurate?", s: "I checked them against the real papers", k: "Guide", w: "guess prediction important questions leaked" },
  { u: "/grade-thresholds", t: "Grade thresholds for every syllabus", s: "The marks needed for each grade", k: "Grade thresholds", w: `a* boundaries 2026 accounting business economics o level igcse a level ${ALL_CODES}` },
  { u: "/syllabus", t: "Syllabus checklists", s: "Every topic, to mark off as you learn it", k: "Syllabus", w: `accounting business economics specification ${ALL_CODES}` },
  { u: "/tools/exam-timetable", t: `Exam dates, ${EXAM_SERIES.name}`, s: "Every Accounting, Business and Economics paper, in date order", k: "Exam dates", w: `pakistan zone 4 when o level igcse a level ${ALL_CODES}` },
  { u: "/key-terms", t: "Key terms", s: "Accounting, Business and Economics words, explained", k: "Key term", w: "vocabulary o level igcse a level" },
  { u: "/key-terms/mixed-up", t: "Easily mixed up", s: "Terms students swap, and how to tell them apart", k: "Key term", w: "difference between confused cash and profit mark up margin" },
  { u: "/past-papers/2027-mocks", t: "2027 Paper 1 mocks", s: "40 question practice papers for Accounting and Economics", k: "Past papers", w: "mock practice paper new syllabus 7707 0452 2281 0455 mcq multiple choice" },
  { u: "/questions", t: "Questions students and parents ask", s: "One page for each question", k: "Question", w: "faq help" },
  { u: "/blog", t: "The Exam Room", s: "Topic guides and exam technique", k: "Page", w: "article notes guide revision accounting business economics" },
  { u: "/tools", t: "Free tools", s: "Calculators, planners and a grade predictor", k: "Page", w: "calculator" },
  { u: "/online-classes", t: "Online classes", s: "Live O Level, IGCSE and A Level classes with me", k: "Page", w: "tuition accounting business economics zoom google meet free trial" },
  { u: "/online-classes/gulf", t: "Online classes from the Gulf", s: "Class times on your clock", k: "Page", w: "tuition uae dubai saudi qatar kuwait bahrain oman" },
  { u: "/about", t: "About me", s: "Who Hamza is", k: "Page", w: "hamza sadakat teacher acca" },
  { u: "/contact", t: "Contact", s: "Send me a message", k: "Page", w: "whatsapp email phone number hamza" },
];

export async function siteRows(): Promise<SiteRow[]> {
  const rows: SiteRow[] = [...PAGES];
  for (const s of PAST_PAPER_SYLLABI) {
    const base = levelWords(s.level);
    rows.push({ u: `/past-papers/${s.slug}`, t: `${s.name} past papers`, s: `${YEAR_RANGE}, with mark schemes${now(s.code)}`, k: "Past papers", w: base });
  }
  for (const { s, num } of paperNumberPages()) {
    const title = paperNumbers(s.code).find((n) => n.num === num)?.title;
    rows.push({ u: paperNumberHref(s.slug, num), t: `${s.code} Paper ${num} past papers`, s: `${s.name.replace(` ${s.code}`, "")}${title ? `, ${title}` : ""}`, k: "Past papers", w: levelWords(s.level) });
  }
  for (const { s, stage } of stagePages()) rows.push({ u: stageHref(s.slug, stage), t: `${stageName(s, stage)} ${s.code} past papers`, s: stagePapers(stage), k: "Past papers", w: "" });
  for (const s of PAST_PAPER_SYLLABI)
    for (const x of seriesFor(s)) rows.push({ u: seriesHref(s.slug, x), t: `${s.name}, ${sessionLabel(x)}`, s: "Every paper, with mark schemes", k: "Past papers", w: "", y: sessionLabel(x) });
  for (const t of THRESHOLD_PAGES) {
    const answer = marksAnswer(t);
    rows.push({ u: `/grade-thresholds/${t.slug}`, t: `${t.name} grade thresholds`, s: `Marks needed for each grade${now(t.code)}`, k: "Grade thresholds", w: `${levelWords(t.level)} a* ${sessionsOf(t.syllabuses[0]).join(" ")}`.toLowerCase(), ...(answer ? { a: [["", answer] as [string, string]] } : {}) });
  }
  for (const s of SYLLABI) {
    rows.push({ u: `/syllabus/${s.slug}`, t: `${s.name} syllabus`, s: `Topic list and official PDF, ${s.exams}`, k: "Syllabus", w: levelWords(s.name.replace(/ (Accounting|Business|Economics).*/, "")) });
  }
  for (const p of TIMETABLE_PAGES) {
    const first = p.papers[0].date;
    const starts = p.groups.map((g) => `${g.label || "First paper"} ${dateLong(g.papers[0].date, false)}`);
    rows.push({
      u: timetableHref(p),
      t: `${p.name} exam dates`,
      s: `${listed(p.codes)}, ${EXAM_SERIES.name}`,
      k: "Exam dates",
      w: "schedule pakistan zone 4 when",
      a: [[first, p.groups.length > 1 ? `First papers in 2027: ${p.groups.map((g) => `${g.label} ${dateShort(g.papers[0].date)}`).join(", ")}.` : `${starts[0]} 2027.`]],
    });
  }
  for (const t of KEY_TERMS) rows.push({ u: `/key-terms/${t.slug}`, t: t.term, s: `What it means, with an exam tip. ${t.group}`, k: "Key term", w: t.levels.map((l) => l.codes).join(" ") });
  for (const s of PAST_PAPER_SYLLABI) {
    if (!hasTopical(s.code)) continue;
    const base = `${s.name.replace(` ${s.short}`, "")} ${levelWords(s.level) === s.level ? "" : levelWords(s.level)}`.trim();
    rows.push({ u: `/past-papers/${s.slug}/topics`, t: `${s.name} questions by topic`, s: `Every past paper question, sorted${now(s.code)}`, k: "Questions by topic", w: base });
    rows.push({ u: `/past-papers/${s.slug}/most-repeated-topics`, t: `${s.short}: most repeated topics`, s: "Counted from every past paper", k: "Most repeated topics", w: base });
    for (const e of topicalFor(s.code)) {
      if (!e.questions.length) continue;
      rows.push({ u: `/past-papers/${s.slug}/topics/${e.slug}`, t: e.sub.name, s: `${e.questions.length} past paper questions, ${s.short}`, k: "Questions by topic", w: `${e.topic.name === e.sub.name ? "" : `${e.topic.name} `}${base}`.toLowerCase() });
    }
  }
  for (const a of await allArticles()) {
    // The address often says it another way than the title does.
    const said = `${a.title} ${a.code} ${a.subject}`.toLowerCase();
    const more = a.slug.split(/[^a-z0-9*]+/).filter((w, i, all) => w && !said.includes(w) && all.indexOf(w) === i);
    rows.push({ u: `/blog/${a.slug}`, t: a.title, s: `${a.subject}, ${a.code.replace(/\s*\u00b7\s*/g, ", ")}`, k: "Article", w: `${a.level} ${more.join(" ")}`.toLowerCase() });
  }
  for (const t of TOOLS) rows.push({ ...t, k: "Tool" });
  for (const q of QUESTION_PAGES) rows.push({ u: questionHref(q), t: q.name, s: `Question ${q.n} of ${cieCode(q.p)}, with a worked solution`, k: "Worked solution", w: `${q.s.subject} ${q.s.level}`.toLowerCase() });
  for (const q of ASKED_QUESTIONS) rows.push({ u: askedPath(q.slug), t: q.question, s: "My answer", k: "Question", w: q.slug.replace(/-/g, " ") });
  for (const p of LEVEL_PAGES) {
    const subject = p.subjectSlug[0].toUpperCase() + p.subjectSlug.slice(1);
    rows.push({ u: levelPath(p.subjectSlug, p.slug), t: `${p.name} ${subject} classes`, s: "Live online classes with me", k: "Page", w: "tuition" });
  }
  return rows;
}
