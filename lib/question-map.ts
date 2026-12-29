/**
 * The question map: every past paper question since 2022 on one sheet, filed
 * under the syllabus topic it tests. References only (paper, question number),
 * never any wording from the papers.
 *
 * Counting rules, the same ones the topic pages use (lib/topical.ts): a
 * multiple choice question sits under its main topic only; a written question
 * also sits under its second topic, marked as second.
 */
import tags from "@/lib/past-paper-tags.json";
import meta from "@/lib/past-paper-meta.json";
import { FIRST_YEAR_IN_SEARCH } from "@/lib/search-visible";
import { PAST_PAPER_SYLLABI, codesLabel, paperNumbers, papersFor, sessionKey, sessionLabel, type PastPaperSyllabus } from "@/lib/past-papers";
import { QUESTION_PAGES } from "@/lib/question-pages";
import { SYLLABUS_CHANGES_2027 } from "@/lib/syllabus-changes-2027";
import { currentSyllabus, hasTopical, topicalFor } from "@/lib/topical";

const T = tags as unknown as Record<string, string[]>;
const M = meta as unknown as { k: Record<string, string>; q: Record<string, number[][]>; w: Record<string, Array<[number, number[][]]>> };

/** The maps shown to search engines for now. The rest stay open to visitors and linked, but out of search until these four earn visits. */
const IN_SEARCH = new Set(["0452", "7707", "9706", "9708"]);
export const mapInSearch = (s: PastPaperSyllabus) => IN_SEARCH.has(s.code);

export const questionMapHref = (s: PastPaperSyllabus) => `/past-papers/${s.slug}/question-map`;
export const questionMapSyllabuses = () => PAST_PAPER_SYLLABI.filter((s) => hasTopical(s.code));
export const QUESTION_MAPS_PUBLISHED = "2026-12-29";

export interface MapSeries {
  /** "s26" */
  key: string;
  /** "May/June 2026" */
  label: string;
}
export interface MapSub {
  num: string;
  name: string;
  /** Its topic page; empty when the topic has no questions at all, so no page. */
  slug: string;
  /** Shown in place of the questions when there are none. */
  empty?: string;
  /**
   * series key → references, packed small because a map holds up to 2,700 of them:
   * "22:3.4,5.6*;41:1.2!" is paper 22 questions 3 and 5, then paper 41 question 1.
   * The number after the dot is the page it starts on, * is a second topic, ! has a page of its own.
   */
  cells: Record<string, string>;
}
export interface QuestionMapData {
  code: string;
  slug: string;
  series: MapSeries[];
  papers: Array<{ num: string; title: string | null }>;
  topics: Array<{ num: string; name: string; subs: MapSub[] }>;
  from: number;
  to: number;
  /** Different questions on the sheet, and how many papers they come from. */
  questions: number;
  paperCount: number;
  /** Questions that fit no topic on this syllabus. */
  untagged: number;
  /** Multiple choice questions Cambridge took out of marking. */
  removed: number;
}

const cache = new Map<string, QuestionMapData>();

export function questionMap(s: PastPaperSyllabus): QuestionMapData {
  const hit = cache.get(s.code);
  if (hit) return hit;
  const own = new Set(QUESTION_PAGES.filter((q) => q.s.code === s.code).map((q) => q.id));
  const syllabusCode = currentSyllabus(s)?.code;
  const isNew = new Set(SYLLABUS_CHANGES_2027.filter((c) => c.courses.some((x) => x.code === syllabusCode)).flatMap((c) => c.newTopics));

  /** subtopic → series → paper → references */
  const at = new Map<string, Map<string, Map<string, string[]>>>();
  const series = new Map<string, MapSeries>();
  const nums = new Set<string>();
  let questions = 0;
  let paperCount = 0;
  let untagged = 0;
  let removed = 0;
  const years: number[] = [];

  for (const p of papersFor(s.code)) {
    if (p.session.y < FIRST_YEAR_IN_SEARCH) continue;
    const key = M.k[p.key];
    const found: Array<{ n: number; page: number; written: boolean }> = [];
    if (M.q?.[p.key] && key)
      M.q[p.key].forEach(([page], i) => {
        if (key[i] === "-" || key[i] === "*") removed++;
        else found.push({ n: i + 1, page, written: false });
      });
    for (const [n, segs] of M.w?.[p.key] ?? []) found.push({ n, page: segs[0]?.[0] ?? 1, written: true });
    if (!found.length) continue;
    const k = sessionKey(p.session);
    series.set(k, { key: k, label: sessionLabel(p.session) });
    years.push(p.session.y);
    nums.add(p.num);
    paperCount++;
    for (const { n, page, written } of found) {
      const id = `${p.key}#${n}`;
      const subs = (T[id] ?? []).slice(0, written ? 2 : 1);
      if (!subs.length) {
        untagged++;
        continue;
      }
      questions++;
      subs.forEach((sub, i) => {
        const bySeries = at.get(sub) ?? new Map<string, Map<string, string[]>>();
        const byPaper = bySeries.get(k) ?? new Map<string, string[]>();
        byPaper.set(p.pv, [...(byPaper.get(p.pv) ?? []), `${n}.${page}${i ? "*" : ""}${own.has(id) ? "!" : ""}`]);
        bySeries.set(k, byPaper);
        at.set(sub, bySeries);
      });
    }
  }

  const topics: QuestionMapData["topics"] = [];
  for (const e of topicalFor(s.code)) {
    let t = topics.at(-1);
    if (!t || t.num !== e.topic.num) topics.push((t = { num: e.topic.num, name: e.topic.name, subs: [] }));
    const cells = Object.fromEntries([...(at.get(e.sub.num) ?? [])].map(([k, byPaper]) => [k, [...byPaper].map(([pv, refs]) => `${pv}:${refs.join(",")}`).join(";")]));
    const none = !Object.keys(cells).length;
    t.subs.push({
      num: e.sub.num,
      name: e.sub.name,
      slug: e.questions.length ? e.slug : "",
      cells,
      ...(none ? { empty: isNew.has(e.sub.num) && !e.questions.length ? "New in 2027, no past questions yet" : `No questions since ${FIRST_YEAR_IN_SEARCH}` } : {}),
    });
  }
  const out: QuestionMapData = {
    code: s.code,
    slug: s.slug,
    series: [...series.values()],
    papers: paperNumbers(s.code).filter((p) => nums.has(p.num)),
    topics,
    from: Math.min(...years),
    to: Math.max(...years),
    questions,
    paperCount,
    untagged,
    removed,
  };
  cache.set(s.code, out);
  return out;
}

/** "0452 Question Map: Past Papers by Topic, 2022 to 2026". Two codes leave no room for the years. */
export function questionMapTitle(s: PastPaperSyllabus, d: QuestionMapData): string {
  const name = `${codesLabel(s).replace(" / ", " and ")} Question Map`;
  const full = `${name}: Past Papers by Topic, ${d.from} to ${d.to}`;
  return full.length <= 60 ? full : `${name}: Past Paper Questions by Topic`;
}

/** 140 to 158 characters for every syllabus. */
export function questionMapDescription(s: PastPaperSyllabus, d: QuestionMapData): string {
  const n = d.questions.toLocaleString("en-GB");
  const tries = [
    `See which ${s.short} past paper question tests which topic, on one sheet. ${n} questions from ${d.from} to ${d.to}, sorted by syllabus topic. Free to print and share.`,
    `See which ${s.short} past paper question tests which topic, on one sheet. ${n} questions from ${d.from} to ${d.to}, sorted by topic. Free to print and share.`,
    `See which ${s.short} past paper question tests which topic, on one sheet. ${n} questions from ${d.from} to ${d.to}, by topic. Free to print.`,
  ];
  return tries.find((t) => t.length <= 158) ?? tries[tries.length - 1];
}
