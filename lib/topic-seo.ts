/**
 * Search snippets and the short factual note for the topical past
 * paper pages (/past-papers/[slug]/topics and each topic under it). Built only
 * from data the site already holds: the page's own question list, the
 * Cambridge syllabus content (lib/syllabus-data) and the blog's article meta.
 * Plain British English, no dashes, no claims the data can't back.
 */
import type { Article } from "@/lib/blog";
import { codesLabel, type PastPaperSyllabus } from "@/lib/past-papers";
import type { SyllabusInfo } from "@/lib/syllabus";
import type { TopicEntry, TopicalQuestion } from "@/lib/topical";

/** Google shows about 60 characters of a title. */
export const TITLE_MAX = 60;
export const DESC_MIN = 140;
export const DESC_MAX = 158;

const SEASON: Record<string, string> = { m: "February/March", s: "May/June", w: "October/November" };
const SEASON_ORDER: Record<string, number> = { m: 0, s: 1, w: 2 };

const fmt = (n: number) => n.toLocaleString("en-GB");
/** No en or em dashes anywhere in generated copy. */
const clean = (t: string) => t.replace(/\s*[–—]\s*/g, ", ").replace(/\s+/g, " ").trim();

const SMALL = new Set(["a", "an", "and", "as", "at", "between", "by", "for", "from", "in", "into", "of", "on", "or", "the", "to", "with"]);
/** "incomplete records" → "Incomplete Records"; leaves "PED", "(HRM)" alone. */
export function titleCase(name: string): string {
  return clean(name)
    .split(" ")
    .map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}
/** For use mid-sentence: lower-cases the first letter of a word unless it is an acronym ("PED"). */
export function lowerName(name: string): string {
  return clean(name)
    .split(" ")
    .map((w) => (/^[(]?[A-Z]{2,}/.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1)))
    .join(" ");
}

/** First candidate that fits a title; the last one cut at a word if none do. */
function fitTitleText(candidates: string[], max = TITLE_MAX): string {
  const hit = candidates.find((c) => c.length <= max);
  if (hit) return hit;
  const last = candidates[candidates.length - 1];
  return last.slice(0, max).replace(/\s+\S*$/, "");
}

/**
 * Picks the first candidate between DESC_MIN and DESC_MAX characters (the
 * candidates are in order of preference); else the longest that fits under
 * DESC_MAX; else the shortest cut at a word.
 */
export function fitDescription(candidates: string[], min = DESC_MIN, max = DESC_MAX): string {
  const list = candidates.map(clean);
  const inRange = list.find((c) => c.length >= min && c.length <= max);
  if (inRange) return inRange;
  const under = list.filter((c) => c.length <= max).sort((a, b) => b.length - a.length)[0];
  if (under) return under;
  const shortest = [...list].sort((a, b) => a.length - b.length)[0];
  return `${shortest.slice(0, max - 1).replace(/[\s,;:]+\S*$/, "")}.`;
}

export interface TopicStats {
  n: number;
  mcq: number;
  written: number;
  /** Distinct exam series ("May/June 2025"). */
  series: number;
  years: number;
  minY: number;
  maxY: number;
  /** "May/June 2025". */
  newest: string;
  mcqPapers: string[];
  writtenPapers: string[];
}

export function topicStats(questions: TopicalQuestion[]): TopicStats {
  const series = new Set(questions.map((q) => `${q.y}${q.s}`));
  const years = [...new Set(questions.map((q) => q.y))].sort((a, b) => a - b);
  const newestQ = questions.reduce<TopicalQuestion | null>(
    (best, q) => (!best || q.y > best.y || (q.y === best.y && (SEASON_ORDER[q.s] ?? 0) > (SEASON_ORDER[best.s] ?? 0)) ? q : best),
    null,
  );
  const papers = (kind: TopicalQuestion["kind"]) => [...new Set(questions.filter((q) => q.kind === kind).map((q) => q.num))].sort();
  return {
    n: questions.length,
    mcq: questions.filter((q) => q.kind === "mcq").length,
    written: questions.filter((q) => q.kind === "written").length,
    series: series.size,
    years: years.length,
    minY: years[0] ?? 0,
    maxY: years[years.length - 1] ?? 0,
    newest: newestQ ? `${SEASON[newestQ.s] ?? ""} ${newestQ.y}`.trim() : "",
    mcqPapers: papers("mcq"),
    writtenPapers: papers("written"),
  };
}


/** Subtopic names that appear twice in one syllabus (9706, 9708) get their number, so titles stay unique. */
function displayName(e: TopicEntry, all: TopicEntry[]) {
  const dup = all.filter((x) => x.sub.name.toLowerCase() === e.sub.name.toLowerCase()).length > 1;
  return { name: e.sub.name, dupNum: dup ? e.sub.num : "" };
}

/** "Incomplete Records: 42 Past Paper Questions (7707)", within 60 characters. */
export function topicTitle(s: PastPaperSyllabus, e: TopicEntry, all: TopicEntry[]): string {
  const { name, dupNum } = displayName(e, all);
  const n = e.questions.length;
  const qs = n === 1 ? "Past Paper Question" : "Past Paper Questions";
  const shortQs = n === 1 ? "Question" : "Questions";
  const full = titleCase(name) + (dupNum ? ` ${dupNum}` : "");
  const noAcronym = titleCase(name.replace(/\s*\([^)]*\)\s*/g, " ")) + (dupNum ? ` ${dupNum}` : "");
  const both = codesLabel(s);
  const candidates = [
    `${full}: ${fmt(n)} ${qs} (${both})`,
    `${full}: ${fmt(n)} ${qs} (${s.code})`,
    `${noAcronym}: ${fmt(n)} ${qs} (${s.code})`,
    `${noAcronym}: ${fmt(n)} ${shortQs} (${s.code})`,
    `${noAcronym.replace(/\b[Tt]he /g, "")}: ${fmt(n)} ${shortQs} (${s.code})`,
  ];
  const hit = candidates.find((c) => c.length <= TITLE_MAX);
  if (hit) return hit;
  // Long subtopic names: shorten the name at a word, keep the count and the code.
  const tail = `: ${fmt(n)} ${shortQs} (${s.code})`;
  const room = TITLE_MAX - tail.length;
  const cut = noAcronym
    .slice(0, room + 1)
    .replace(/\s+\S*$/, "")
    .replace(/[\s,]+(?:and|of|for|to|the|in|a|an|or|with|between)$/i, "")
    .replace(/[\s,]+$/, "");
  return fitTitleText([`${cut}${tail}`]);
}

const kindsWord = (st: TopicStats) =>
  st.mcq && st.written ? "multiple choice and written" : st.mcq ? "multiple choice" : "written";

/** 140 to 158 characters: what is on the page, the count, the newest series, "with mark schemes". */
export function topicDescription(s: PastPaperSyllabus, e: TopicEntry, all: TopicEntry[]): string {
  const st = topicStats(e.questions);
  const { name, dupNum } = displayName(e, all);
  const lname = lowerName(name) + (dupNum ? ` (${dupNum})` : "");
  const names = [s.next ? `${s.name} and ${s.next.code}` : s.name, s.name, s.short, s.code];
  const qs = st.n === 1 ? "past paper question" : "past paper questions";
  const ms = st.n === 1 ? "with the mark scheme" : "with mark schemes";
  const kinds = [`, ${kindsWord(st)}`, ""];
  const series =
    st.series === 1
      ? [`, from ${st.newest}`]
      : [`, from ${fmt(st.series)} exam series up to ${st.newest}`, `, from ${fmt(st.series)} series up to ${st.newest}`, `, newest ${st.newest}`];
  const order = st.n > 1 ? [", newest first", ""] : [""];
  const tails = [st.mcq ? " Answer the MCQs on screen. Free." : " Free, no sign up needed.", " Free, no ads.", " Free.", ""];
  // Every combination, most informative first; fitDescription takes the first between 140 and 158 characters.
  const out: string[] = [];
  for (const nm of names)
    for (const k of kinds)
      for (const sr of series)
        for (const o of order)
          for (const t of tails) out.push(`${fmt(st.n)} ${nm} ${qs} on ${lname}${k}${sr}${o}, ${ms}.${t}`);
  return fitDescription(out);
}

/**
 * Under "About these questions": how far back they go, and why older ones carry another code. The count,
 * the kinds of question and the topic are already at the top of the page, so nothing here repeats them.
 */
export function topicIntro(s: PastPaperSyllabus, e: TopicEntry, syl: SyllabusInfo | null): string[] {
  const st = topicStats(e.questions);
  const span = st.minY === st.maxY ? `${st.maxY}` : `${st.minY} to ${st.maxY}`;
  return [
    st.series === 1 ? `From the ${st.newest} exams.` : `From ${fmt(st.series)} exam series, ${span}, newest first.`,
    s.next && syl ? `Older ${s.code} questions are filed under the new ${syl.code} syllabus topics.` : "",
  ].filter(Boolean);
}

/* Blog articles that clearly match a topic. */

const GENERIC = new Set(
  (
    "about account accounting accounts after also answer answers business change changes choice code economic economics every example examples " +
    "explain explained financial format formats formula formulas from full grade guide igcse into introduction level levels market markets mark marks " +
    "method methods multiple paper papers parent parents practice question questions score statement statements step steps " +
    "syllabus system systems threshold thresholds tips type types what when which with worked your their other different"
  ).split(" "),
);
const stem = (w: string) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const tokens = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .split(/[^a-z]+/)
      .map(stem)
      .filter((w) => w.length >= 4 && !GENERIC.has(w)),
  );

/** "IGCSE 0452 · O Level 7707" contains the page's code (or its new code). */
const coversCode = (a: Article, s: PastPaperSyllabus) =>
  [s.code, s.next?.code].filter(Boolean).some((c) => new RegExp(`\\b${c}\\b`).test(a.code));

/**
 * Articles whose slug does not spell out its subtopic's name, filed by hand under the subtopic
 * numbers they teach (each checked against the syllabus point lists, 13 Dec 2026). Before this,
 * 27 of 70 topic articles had no topic page linking to them. The numbers are the same in each
 * pair of syllabuses (0452 and 7707, 0455 and 2281, 0264 and 7081).
 */
const ARTICLE_SUBTOPICS: Record<string, string[]> = {
  // 9706
  "a-level-accounting-depreciation-questions": ["1.3"],
  "as-level-accounting-9706-control-accounts-bank-reconciliation": ["1.4"],
  "as-level-accounting-9706-correction-of-errors-suspense": ["1.4"],
  "a-level-accounting-9706-limited-company-accounts": ["1.5"],
  "as-level-accounting-9706-ratio-analysis": ["1.6"],
  "as-level-accounting-9706-inventory-fifo-avco": ["2.1"],
  "as-level-accounting-9706-absorption-costing": ["2.2"],
  "as-level-accounting-9706-marginal-costing-break-even": ["2.2"],
  "a-level-accounting-9706-partnership-changes-goodwill": ["3.1"],
  "a-level-accounting-9706-statement-of-cash-flows": ["3.1"],
  "a-level-accounting-9706-international-accounting-standards": ["3.2"],
  "a-level-accounting-9706-standard-costing-variances": ["4.2"],
  // 9708
  "as-level-economics-9708-price-controls-taxes-subsidies": ["3.2"],
  // 0452 and 7707
  "igcse-o-level-accounting-correction-of-errors-suspense-account": ["3.2"],
  "igcse-o-level-accounting-accruals-and-prepayments-0452-7707": ["4.3"],
  "igcse-o-level-accounting-income-statement-format": ["5.1"],
  "igcse-o-level-accounting-statement-of-financial-position-format": ["5.1"],
  "igcse-o-level-accounting-ethics-technology-sustainability-0452-7707": ["7.2", "7.3"],
  // 0264 and 7081 (also shown on the 0450 and 7115 past paper topic pages)
  "igcse-o-level-business-recruitment-selection-training-0264-7081": ["2.1"],
  "igcse-o-level-business-motivation-theories-0264-7081": ["2.4"],
  "igcse-o-level-business-sources-of-finance-0264-7081": ["5.1"],
  // 0455 and 2281
  "igcse-o-level-economics-demand-and-supply": ["2.2", "2.3", "2.4"],
  "igcse-o-level-economics-workers-wages-0455-2281": ["3.3"],
};

/**
 * Up to three articles for the same syllabus code: those whose slug's distinctive words
 * all appear in the subtopic name ("Bank reconciliation" →
 * igcse-o-level-accounting-bank-reconciliation), and those filed under the subtopic by hand
 * above. Skips hrefs already on the page.
 */
export function topicArticles(s: PastPaperSyllabus, e: TopicEntry, articles: Article[], skip: string[] = []): Array<{ href: string; label: string }> {
  // Every distinctive word of the article's slug must be in the subtopic name: "price-elasticity-of-demand"
  // matches "Price elasticity of demand (PED)" but not "Price elasticity of supply (PES)".
  const want = tokens(e.sub.name);
  if (!want.size) return [];
  return articles
    .filter((a) => coversCode(a, s) && !skip.includes(`/blog/${a.slug}`))
    .map((a) => ({ a, have: [...tokens(a.slug)] }))
    .filter((x) => (x.have.length > 0 && x.have.every((w) => want.has(w))) || !!ARTICLE_SUBTOPICS[x.a.slug]?.includes(e.sub.num))
    .sort((x, y) => y.have.length - x.have.length)
    .slice(0, 3)
    .map(({ a }) => ({ href: `/blog/${a.slug}`, label: clean(a.title.replace(/\s*\([^)]*\)\s*$/, "")) }));
}

/* Topic index pages. */

/** Distinct questions across a syllabus (a written question can sit under two subtopics). */
export function indexStats(entries: TopicEntry[]) {
  const ids = new Set<string>();
  const years = new Set<number>();
  for (const e of entries)
    for (const q of e.questions) {
      ids.add(q.id);
      years.add(q.y);
    }
  const ys = [...years].sort((a, b) => a - b);
  return { questions: ids.size, topics: entries.filter((e) => e.questions.length).length, minY: ys[0] ?? 0, maxY: ys[ys.length - 1] ?? 0 };
}

export function topicIndexTitle(s: PastPaperSyllabus, entries: TopicEntry[], searchName: string): string {
  const { questions } = indexStats(entries);
  const n = fmt(questions);
  return fitTitleText([
    `${searchName} Topical Past Papers: ${n} Questions`,
    `${s.name} Topical Past Papers: ${n} Questions`,
    `${s.name} Topical Past Papers (${n} Questions)`,
    `${s.level === "AS and A Level" ? "A Level" : s.level} ${s.short} Topical Past Papers: ${n} Questions`,
    `${s.short} Topical Past Papers: ${n} Questions`,
  ]);
}

export function topicIndexDescription(s: PastPaperSyllabus, entries: TopicEntry[]): string {
  const st = indexStats(entries);
  const name = s.next ? `${s.name} and ${s.next.code}` : s.name;
  const years = st.minY === st.maxY ? `${st.maxY}` : `${st.minY} to ${st.maxY}`;
  const base = `${fmt(st.questions)} ${name} past paper questions sorted into ${st.topics} syllabus topics, ${years}, with mark schemes.`;
  return fitDescription([
    `${base} Answer multiple choice on screen. Free, no ads.`,
    `${base} Answer MCQs on screen. Free, no ads.`,
    `${base} Free, no ads.`,
    `${base} Free.`,
    base,
  ]);
}

export function topicsHubDescription(all: Array<{ s: PastPaperSyllabus; entries: TopicEntry[] }>): string {
  const total = all.reduce((n, x) => n + indexStats(x.entries).questions, 0);
  const base = `${fmt(total)} Cambridge O Level, IGCSE and A Level Accounting, Business and Economics past paper questions sorted by syllabus topic, with mark schemes.`;
  return fitDescription([`${base} Free, no ads.`, `${base} Free.`, base]);
}
