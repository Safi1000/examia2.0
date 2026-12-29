/**
 * "Try a real exam question" inside an article: up to three past paper questions on the
 * article's own topic, answered on the page. Server only (reads small files from public/).
 *
 * The topic is found the way the "Practise this" links find it (lib/article-practice.ts).
 * Multiple choice with a written reason comes first, then multiple choice without one,
 * then a written question with its mark scheme. An article with none of these gets nothing.
 */
import fs from "node:fs";
import path from "node:path";
import type { Article } from "@/lib/blog";
import { readTopicFile, type TopicItem } from "@/lib/mcq-practice";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { typedFor } from "@/lib/topic-page";
import { topicArticles } from "@/lib/topic-seo";
import { topicalFor, type TopicalQuestion } from "@/lib/topical";

export interface ArticleQuestions {
  /** Multiple choice, one to three. Empty when `written` is used instead. */
  items: TopicItem[];
  /** The rest of the topic's multiple choice, on its own page. */
  more: { href: string; count: number } | null;
  written?: { label: string; seg: TopicalQuestion["segs"][number]; markScheme: string };
}

const PICK = 3;

/** Chosen by hand: the first PED question is the sum the article has just worked. */
const PICKS: Record<string, { topic: string; ids: string[] }> = {
  "igcse-economics-price-elasticity-of-demand": {
    topic: "/past-papers/igcse-economics-0455/topics/2-6-price-elasticity-of-demand-ped",
    ids: ["0455_w24_13#7", "0455_w23_12#7", "0455_w25_11#7"],
  },
  // An overdraft, interest on capital, a manufacturing account: three of the layouts on that page.
  "igcse-o-level-accounting-formats": {
    topic: "/past-papers/igcse-accounting-0452/topics/5-1-sole-traders",
    ids: ["0452_s25_11#21", "0452_w22_11#21", "0452_s25_11#26"],
  },
  // What the statement is for, then two that change gross profit. The topic page itself has only one on this statement.
  "igcse-o-level-accounting-income-statement-format": {
    topic: "/past-papers/igcse-accounting-0452/topics/5-1-sole-traders",
    ids: ["0452_s25_12#20", "0452_s23_11#20", "0452_w23_11#16"],
  },
};

/**
 * One syllabus topic can hold several articles' worth of questions ("Traditional costing methods"
 * is absorption, marginal and break even). For these the question itself must mention the article's
 * subject. Matched against the question's own words, which are stored without spaces.
 */
const FOCUS: Record<string, RegExp> = {
  "a-level-accounting-9706-limited-company-accounts": /limitedcompany|ordinaryshare|dividend|debenture|retainedearnings|sharepremium|rightsissue|bonusissue/,
  "a-level-accounting-9706-partnership-changes-goodwill": /partner|goodwill/,
  "a-level-accounting-9706-statement-of-cash-flows": /cashflow/,
  "a-level-accounting-depreciation-questions": /depreciat|disposal/,
  "as-level-accounting-9706-absorption-costing": /(?<!under)absorptioncosting|overheadabsor|absorptionrate|apportion/,
  "as-level-accounting-9706-control-accounts-bank-reconciliation": /controlaccount|bankstatement|bankreconciliation|unpresented/,
  "as-level-accounting-9706-correction-of-errors-suspense": /suspense|error/,
  "as-level-accounting-9706-inventory-fifo-avco": /fifo|avco|firstinfirstout/,
  "as-level-accounting-9706-marginal-costing-break-even": /marginalcost|contribution|breakeven/,
  "as-level-accounting-9706-ratio-analysis": /ratio|margin|returnoncapital|turnover/,
  "as-level-economics-9708-current-account-balance-of-payments": /currentaccount/,
  "as-level-economics-9708-yed-xed-income-cross-elasticity": /incomeelasticity|crosselasticity/,
  "as-level-economics-9708-price-controls-taxes-subsidies": /^(?!.*directgovernmentprovision).*(maximumprice|minimumprice|indirecttax|subsidy)/,
  "igcse-o-level-accounting-control-accounts": /controlaccount/,
  "igcse-o-level-accounting-statement-of-financial-position-format": /financialposition|currentasset|currentliabilit|workingcapital|capitalemployed/,
};

/** Written questions chosen by hand. This one asks for a pricing method, just after the article lists them. */
const WRITTEN: Record<string, string> = { "as-level-business-9609-marketing-mix": "9609_w25_13#1" };

const ROOT = path.join(process.cwd(), "public", "mcq-reasons");

/** Topic page address to its file of reasons ("/mcq-reasons/0455/2-6.json"). */
let index: Map<string, string> | null = null;
function reasonFiles(): Map<string, string> {
  if (index) return index;
  const rows = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, "index.json"), "utf8")) as Record<string, Array<{ file?: string; all?: string }>>).flat();
  return (index = new Map(rows.flatMap((r) => (r.all && r.file ? [[r.all, r.file] as const] : []))));
}
/**
 * On content the syllabus for 2027 no longer has: the claimant count, the causes of deflation,
 * fixed exchange rates and accounting standards. The articles themselves say it has gone.
 */
const OLD = new Set(["0455_s25_13#23", "0455_s25_13#24", "0455_w22_13#22", "0455_w23_12#18", "0455_s23_13#18", "0455_s22_12#27", "0452_w22_11#35"]);
/** The topic's questions that have both a picture and a reason. */
function withReasons(topic: string): TopicItem[] {
  const file = reasonFiles().get(topic);
  if (!file) return [];
  const items = readTopicFile(JSON.parse(fs.readFileSync(path.join(ROOT, file.replace(/^\/mcq-reasons\//, "")), "utf8")));
  return (items ?? []).filter((q) => q.seg && q.reason && !OLD.has(q.id ?? ""));
}

let words: Record<string, string> | null = null;
const questionWords = (id: string) => (words ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), "lib", "past-paper-qtext.json"), "utf8")) as Record<string, string>)[id] ?? "";

const SERIES: Record<string, string> = { m: "February/March", s: "May/June", w: "October/November" };
const paperOf = (q: TopicalQuestion) => {
  const [code, variant] = q.c.split("/");
  return `${code}/${variant}, ${SERIES[q.s]} ${q.y}`;
};
const asItem = (q: TopicalQuestion): TopicItem => ({ id: q.id, paper: paperOf(q), questionPaper: q.href, seg: q.segs[0], n: q.n, correct: q.a ?? "" });

/** With its wording where that is typed, which reads far better on a phone than the picture of the paper. */
const typed = (q: TopicItem): TopicItem => {
  const text = q.id ? typedFor(q.id) : undefined;
  return text ? { ...q, text } : q;
};

const allTopics = () => PAST_PAPER_SYLLABI.flatMap((s) => topicalFor(s.code).map((e) => ({ s, e, href: `/past-papers/${s.slug}/topics/${e.slug}` })));

/**
 * Questions chosen by their ids, for a key term, leading on to the topic page the first one is
 * filed under. An id with no picture or reason is left out.
 */
export function questionsById(ids: string[]): ArticleQuestions | null {
  const topics = allTopics();
  const codes = new Set(ids.map((id) => id.slice(0, 4)));
  const all = new Map(topics.filter((t) => codes.has(t.s.code)).flatMap((t) => withReasons(t.href)).map((q) => [q.id, q]));
  const items = ids.flatMap((id) => all.get(id) ?? []);
  if (!items.length) return null;
  const home = topics.find((t) => t.e.questions.some((q) => q.id === ids[0]));
  const left = home?.e.questions.filter((q) => q.kind === "mcq" && !ids.includes(q.id)).length ?? 0;
  return { items: items.map(typed), more: home && left > 0 ? { href: `${home.href}?paper=mcq`, count: left } : null };
}

export function articleQuestions(a: Article): ArticleQuestions | null {
  const topics = allTopics();
  const more = (href: string, used: number) => {
    const count = (topics.find((t) => t.href === href)?.e.questions.filter((q) => q.kind === "mcq").length ?? 0) - used;
    return count > 0 ? { href: `${href}?paper=mcq`, count } : null;
  };

  const hand = PICKS[a.slug];
  if (hand) {
    const all = new Map(topics.flatMap((t) => (t.s.slug === hand.topic.split("/")[2] ? withReasons(t.href) : [])).map((q) => [q.id, q]));
    const items = hand.ids.flatMap((id) => all.get(id) ?? []);
    if (items.length) return { items: items.map(typed), more: more(hand.topic, items.length) };
  }

  const mine = topics.filter((t) => t.e.questions.length > 0 && topicArticles(t.s, t.e, [a]).length > 0);
  const focus = FOCUS[a.slug];
  const onSubject = (q: { id?: string }) => !focus || focus.test(questionWords(q.id ?? ""));

  /** The topic with the most to offer, and its first three questions. */
  const best = (get: (t: (typeof mine)[number]) => TopicItem[]): ArticleQuestions | null => {
    const [top] = mine
      .map((t) => ({ t, list: get(t).filter(onSubject) }))
      .filter((x) => x.list.length > 0)
      .sort((x, y) => y.list.length - x.list.length);
    if (!top) return null;
    const items = top.list.slice(0, PICK);
    return { items: items.map(typed), more: more(top.t.href, items.length) };
  };

  // Without a reason, only questions whose wording is typed: the newest papers' pictures carry another site's stamp.
  const plain = (t: (typeof mine)[number]) => t.e.questions.filter((q) => q.kind === "mcq" && q.a && q.segs.length === 1 && typedFor(q.id) && (a.level !== "AS Level" || q.num === "1")).map(asItem);
  const mcq = best((t) => withReasons(t.href)) ?? best(plain);
  if (mcq) return mcq;

  // Written only: the newest short question that is one clean picture. A tall one is a whole page of case study.
  const chosen = WRITTEN[a.slug];
  const written = mine
    .flatMap((t) => t.e.questions.filter((q) => q.kind === "written" && q.y < 2026 && q.segs.length === 1 && q.segs[0].b - q.segs[0].t < 0.12))
    .sort((x, y) => Number(y.id === chosen) - Number(x.id === chosen) || y.y - x.y)[0];
  if (!written) return null;
  return {
    items: [],
    more: null,
    written: { label: `Question ${written.n}, ${paperOf(written)}`, seg: written.segs[0], markScheme: `${written.href}#ms${written.ms ? `-${written.ms}` : ""}` },
  };
}

/**
 * Where the question goes: above the heading that matches, so it always follows the part that
 * teaches it and never splits a worked example. If the heading is reworded, or the article is
 * not listed, it goes above the third heading.
 */
const BEFORE: Record<string, RegExp> = {
  "a-level-accounting-9706-budgeting-paper-4": /linked budgets fit/i,
  "a-level-accounting-9706-limited-company-accounts": /company statement of financial position/i,
  "a-level-accounting-depreciation-questions": /^Worked example/i,
  "as-level-business-9609-marketing-mix": /promotion methods/i,
  "a-level-economics-9708-market-structures": /shut down/i,
  "as-level-accounting-9706-absorption-costing": /^Under or over/i,
  "as-level-accounting-9706-control-accounts-bank-reconciliation": /How is it marked/i,
  "as-level-accounting-9706-correction-of-errors-suspense": /How do Paper 1/i,
  "as-level-accounting-9706-marginal-costing-break-even": /different profits/i,
  "as-level-accounting-9706-ratio-analysis": /evaluate ratios/i,
  "as-level-economics-9708-aggregate-demand-aggregate-supply": /movement along/i,
  "as-level-economics-9708-current-account-balance-of-payments": /syllabus say/i,
  "as-level-economics-9708-price-controls-taxes-subsidies": /maximum price work/i,
  "as-level-economics-9708-yed-xed-income-cross-elasticity": /elasticity of supply/i,
  "igcse-accounting-partnership-accounts": /profit is too small/i,
  "igcse-accounting-trial-balance": /How often/i,
  "igcse-economics-market-failure": /merit and demerit/i,
  "igcse-economics-price-elasticity-of-demand": /PED.*negative/i,
  "igcse-o-level-accounting-bank-reconciliation": /two layouts/i,
  "igcse-o-level-accounting-books-of-prime-entry-0452-7707": /general journal/i,
  "igcse-o-level-accounting-business-documents-0452-7707": /What does an invoice show/i,
  "igcse-o-level-accounting-capital-and-revenue-expenditure-0452-7707": /Worked example 2/i,
  "igcse-o-level-accounting-clubs-and-societies": /subscriptions account/i,
  "igcse-o-level-accounting-concepts-0452-7707": /concepts tested/i,
  "igcse-o-level-accounting-control-accounts": /side does each item go in the sales/i,
  "igcse-o-level-accounting-correction-of-errors-suspense-account": /correcting journal/i,
  "igcse-o-level-accounting-depreciation-and-disposal-0452-7707": /bought or sold during/i,
  "igcse-o-level-accounting-formats": /partnership/i,
  "igcse-o-level-accounting-income-statement-format": /year end adjustment/i,
  "igcse-o-level-accounting-incomplete-records": /missing sales/i,
  "igcse-o-level-accounting-inventory-valuation-0452-7707": /item by item/i,
  "igcse-o-level-accounting-limited-company-accounts-0452-7707": /layout of a limited company/i,
  "igcse-o-level-accounting-manufacturing-accounts": /trading section/i,
  "igcse-o-level-accounting-statement-of-financial-position-format": /end adjustments/i,
  "igcse-o-level-economics-economic-growth-0455-2281": /causes economic growth/i,
  "igcse-o-level-economics-exchange-rates-0455-2281": /export and import prices/i,
  "igcse-o-level-economics-fiscal-policy-0455-2281": /governments spend/i,
  "igcse-o-level-economics-inflation-0455-2281": /gains and who loses/i,
  "igcse-o-level-economics-price-elasticity-of-supply-0455-2281": /PES matters/i,
  "igcse-o-level-economics-production-possibility-curve-0455-2281": /movement along/i,
  "igcse-o-level-economics-trade-restrictions-globalisation-0455-2281": /tariff do/i,
  "igcse-o-level-economics-unemployment-0455-2281": /consequences of unemployment/i,
  "igcse-o-level-economics-workers-wages-0455-2281": /earn more than others/i,
};

/** The id of the heading the question goes above. */
export function questionPlace(slug: string, headings: Array<{ id: string; text: string }>): string | null {
  const by = BEFORE[slug];
  const hand = by && headings.find((h) => by.test(h.text));
  return (hand ?? headings[2] ?? headings[headings.length - 1])?.id ?? null;
}
