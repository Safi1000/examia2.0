/**
 * Topic practice on the past paper checker (/tools/past-paper-mcq).
 *
 * One topic is one small file, public/mcq-reasons/<code>/<topic>.json, made by
 * scripts/build-mcq-reasons.mjs. It holds where each question is (paper, number,
 * page), the official answer letter and, where one exists, the reason in plain
 * words. The question itself is shown as a picture of the official paper, the
 * same one the past paper topic pages use, never typed out here.
 *
 * Pure rules only, tested by `node scripts/build-mcq-reasons.mjs --check`.
 */
import { directPaperPdf } from "@/lib/paper-files";
import type { PageQuestion, QuestionText, Seg } from "@/lib/topical";

const LETTERS = ["A", "B", "C", "D"];

/** Why the right letter is right, why each other letter is wrong, one rule to remember. */
export interface Reason {
  why: string;
  not: Record<string, string>;
  rule: string;
}

export interface TopicItem {
  /** "0452_m22_12#1", when the answer should join this device's past paper progress. */
  id?: string;
  /** "9708/11, June 2024" */
  paper: string;
  questionPaper: string;
  /** The page of the paper the question is on. */
  page?: number;
  /** The question on that page, as a picture. */
  seg?: Seg;
  /** Its wording, where that is typed: shown instead of the picture. */
  text?: QuestionText;
  n: number;
  correct: string;
  note?: string;
  reason?: Reason;
}

/** One topic to pick: its questions are either here (`items`) or in a small file to fetch. */
export interface TopicSet {
  topic: string;
  items?: TopicItem[];
  file?: string;
  /** How many questions the file holds. */
  count?: number;
  /** Every question in it has a reason. */
  reasons?: boolean;
  /** Every past paper question on the topic, on its own page. */
  all?: string;
}

/** [paper (index in p), question number, page, letter, [why, {letter: why not}, rule]?] */
type Row = [number, number, number, string, [string, Record<string, string>, string]?];
export interface TopicFile {
  p: string[];
  q: Row[];
  /** Where each question sits on its page, in the order of q: [top, bottom, page shape when not A4]. */
  c?: number[][];
}

const SERIES: Record<string, string> = { m: "February/March", s: "May/June", w: "October/November" };

/** The questions in a topic file, or null when the file is not what it should be. */
export function readTopicFile(f: unknown): TopicItem[] | null {
  const file = f as TopicFile | null;
  if (!file || !Array.isArray(file.p) || !Array.isArray(file.q) || !file.q.length) return null;
  const out: TopicItem[] = [];
  for (const [i, row] of file.q.entries()) {
    if (!Array.isArray(row)) return null;
    const [pi, n, page, correct, r] = row;
    const m = /^(\d{4})_([msw])(\d\d)_(\d+)$/.exec(file.p[pi] ?? "");
    if (!m || !Number.isInteger(n) || n < 1 || !LETTERS.includes(correct)) return null;
    const [, code, series, year, variant] = m;
    const known = Number.isInteger(page) && page > 0;
    const pdf = directPaperPdf(`/papers/pdf/${code}_${series}${year}_qp_${variant}.pdf`);
    const [t, b, shape = 1.414] = file.c?.[i] ?? [];
    out.push({
      id: `${m[0]}#${n}`,
      paper: `${code}/${variant}, ${SERIES[series]} 20${year}`,
      questionPaper: known ? `${pdf}#page=${page}` : pdf,
      page: known ? page : undefined,
      seg: known && t >= 0 && b > t && b <= 1 ? { img: `/papers/img/${code}_${series}${year}_qp_${variant}/${page}.jpg`, t, b, r: shape } : undefined,
      n,
      correct,
      reason: Array.isArray(r) && r[0] && r[2] ? { why: r[0], not: r[1] ?? {}, rule: r[2] } : undefined,
    });
  }
  return out;
}

/** A question from a topic page or /api/questions, as the practice card asks it. Null without an answer letter. */
export function asItem(q: Pick<PageQuestion, "id" | "c" | "n" | "s" | "y" | "href" | "segs" | "a" | "text">, reason?: Reason): TopicItem | null {
  if (!q.a) return null;
  const [code, variant] = q.c.split("/");
  return { id: q.id, paper: `${code}/${variant}, ${SERIES[q.s]} ${q.y}`, questionPaper: q.href, seg: q.segs[0], n: q.n, correct: q.a, text: q.text, reason };
}

/** The longest set. A topic with more is split into sets of nearly the same length. */
export const SET_MAX = 10;

/** 14 questions are two sets of 7, not a 10 and a 4. */
export function splitSets<T>(items: T[], max = SET_MAX): T[][] {
  const count = Math.ceil(items.length / max);
  const out: T[][] = [];
  for (let k = 0, at = 0; k < count; k++) {
    const size = Math.ceil((items.length - at) / (count - k));
    out.push(items.slice(at, at + size));
    at += size;
  }
  return out;
}

/** Marks a question whose answer was shown rather than found. */
export const SHOWN = "?";

/**
 * Where a student is in one set. `tries[i]` is every letter tapped on question
 * i, in order ("BC": B first, then C), with "?" when the answer was shown.
 */
export interface Run {
  set: number;
  i: number;
  tries: string[];
}
export const newRun = (set = 0): Run => ({ set, i: 0, tries: [] });

const triesAt = (run: Run) => run.tries[run.i] ?? "";
export const solved = (item: TopicItem, tries: string) => tries.includes(item.correct) || tries.includes(SHOWN);

/** Taps a letter ("?" shows the answer). A second tap on the same letter, or one after the answer is out, changes nothing. */
export function pick(run: Run, items: TopicItem[], letter: string): Run {
  const item = items[run.i];
  const t = triesAt(run);
  if (!item || solved(item, t) || t.includes(letter)) return run;
  const tries = [...run.tries];
  tries[run.i] = t + letter;
  return { ...run, tries };
}

/** The next question, or the score after the last. Pressing twice cannot skip a question. */
export function next(run: Run, items: TopicItem[]): Run {
  const item = items[run.i];
  return item && solved(item, triesAt(run)) ? { ...run, i: run.i + 1 } : run;
}

/** Only the first tap counts. */
export const firstRight = (item: TopicItem, tries: string) => tries[0] === item.correct;
export const score = (run: Run, items: TopicItem[]) => items.filter((q, i) => firstRight(q, run.tries[i] ?? "")).length;

export interface Fix {
  item: TopicItem;
  /** The rule to remember, or the right letter when there is no reason yet. */
  text: string;
}

/** The two things to fix first: the questions that took the most tries, each rule once. */
export function fixFirst(run: Run, items: TopicItem[]): Fix[] {
  const cost = (t: string) => (t.includes(SHOWN) ? 4 : t.length);
  const missed = items
    .map((item, i) => ({ item, i, t: run.tries[i] ?? "" }))
    .filter((x) => x.t && !firstRight(x.item, x.t))
    .sort((a, b) => Number(!!b.item.reason) - Number(!!a.item.reason) || cost(b.t) - cost(a.t) || a.i - b.i);
  const out: Fix[] = [];
  for (const { item } of missed) {
    const text = item.reason?.rule ?? `The answer to this one is ${item.correct}. Go back over it in the paper.`;
    if (item.reason && out.some((x) => x.text === text)) continue;
    out.push({ item, text });
    if (out.length === 2) break;
  }
  return out;
}

/** What this tab remembers, so a phone that drops the page while the paper is open brings the student back to the same question. */
export interface Saved {
  topic: string;
  run: Run;
}
export function readSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Saved;
    const r = s?.run;
    const whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
    if (typeof s?.topic !== "string" || !r || !whole(r.set) || !whole(r.i) || !Array.isArray(r.tries)) return null;
    if (!r.tries.every((t) => typeof t === "string" && /^[ABCD]{0,4}\??$/.test(t))) return null;
    return { topic: s.topic, run: { set: r.set, i: r.i, tries: r.tries } };
  } catch {
    return null;
  }
}

/** A saved place only counts if it still fits the questions (they can change between visits). */
export function fits(run: Run, items: TopicItem[] | undefined): items is TopicItem[] {
  if (!items?.length || run.i > items.length || run.tries.length > items.length) return false;
  return items.slice(0, run.i).every((q, i) => solved(q, run.tries[i] ?? ""));
}
