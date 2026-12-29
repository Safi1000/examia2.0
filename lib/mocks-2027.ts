/**
 * The 2027 Paper 1 mocks: 40 questions each, in the length, time and topic mix
 * Cambridge set for exams from 2027. The questions are in lib/mocks-2027.json,
 * chosen and checked by scripts/build-2027-mocks.mjs. Server only: the pages
 * hand each mock its own 40 questions.
 */
import data from "@/lib/mocks-2027.json";
import meta from "@/lib/past-paper-meta.json";
import { readTopicFile, type Reason, type TopicItem } from "@/lib/mcq-practice";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { syllabusByCode } from "@/lib/syllabus";
import { topicalHrefFor } from "@/lib/topical";
import type { QuestionText } from "@/lib/topical";

export const MOCKS_PATH = "/past-papers/2027-mocks";
export const MOCKS_PUBLISHED = "2026-12-29";

interface Row {
  /** [paper, question number, page] of a past paper question. */
  id?: [string, number, number];
  /** Where it sits on the page. */
  c?: number[];
  sub: string;
  /** The answer. */
  a: string;
  t: [string, string[]];
  r: [string, Record<string, string>, string];
  /** Written by me: the page of the syllabus document it comes from. */
  mine?: number;
}
const DATA = data as unknown as Record<string, Row[]>;

/** The start of every topic page address, by level. */
export interface MockLevel {
  code: string;
  level: string;
  slug: string;
}

export interface MockQuestion extends TopicItem {
  text: QuestionText;
  reason: Reason;
  sub: string;
  /** The syllabus page, on a question I wrote. */
  mine?: number;
}

/** A syllabus point: its name, and its practice page for each level when it has one. */
export interface MockTopic {
  name: string;
  hrefs: Array<string | null>;
}

export interface Mock {
  id: string;
  subject: "Accounting" | "Economics";
  n: number;
  minutes: number;
  /** O Level first, then IGCSE. Both sit the same kind of Paper 1. */
  levels: [MockLevel, MockLevel];
  mine: number;
}

/** "Microeconomic decision-makers" as the site writes it. */
const plain = (name: string) => name.replace(/-/g, " ");
const level = (code: string): MockLevel => {
  const s = PAST_PAPER_SYLLABI.find((x) => x.code === code)!;
  return { code, level: s.level, slug: s.slug };
};
const SUBJECTS = {
  accounting: { subject: "Accounting", minutes: 90, codes: ["7707", "0452"] },
  economics: { subject: "Economics", minutes: 60, codes: ["2281", "0455"] },
} as const;

export const MOCKS: Mock[] = Object.entries(DATA).map(([id, rows]) => {
  const [key, n] = id.split("-") as [keyof typeof SUBJECTS, string];
  const s = SUBJECTS[key];
  return { id, subject: s.subject, n: Number(n), minutes: s.minutes, levels: [level(s.codes[0]), level(s.codes[1])], mine: rows.filter((r) => r.mine).length };
});
export const mockById = (id: string) => MOCKS.find((m) => m.id === id) ?? null;
/** Google is offered the first mock of each subject. The rest differ only in their questions. */
export const mockInSearch = (m: Mock) => m.n === 1;
export const mockHref = (id: string) => `${MOCKS_PATH}/${id}`;

/** The 40 questions, in order. */
export function mockQuestions(id: string): MockQuestion[] {
  return DATA[id].map((q, i) => {
    const text = { stem: q.t[0], options: q.t[1] };
    const reason = { why: q.r[0], not: q.r[1], rule: q.r[2] };
    const past = q.id && readTopicFile({ p: [q.id[0]], q: [[0, q.id[1], q.id[2], q.a, q.r]], c: q.c ? [q.c] : undefined })?.[0];
    return past ? { ...past, text, reason, sub: q.sub } : { paper: "", questionPaper: "", n: i + 1, correct: q.a, text, reason, sub: q.sub, mine: q.mine };
  });
}

/** The main topics with how many questions each has in this mock. */
export function mockMix(m: Mock): Array<{ num: string; name: string; count: number }> {
  return (syllabusByCode(m.levels[0].code)?.topics ?? []).map((t) => ({ num: t.num, name: plain(t.name), count: DATA[m.id].filter((q) => q.sub.split(".")[0] === t.num).length }));
}

/** Every syllabus point this mock asks about. */
export function mockTopics(m: Mock): Record<string, MockTopic> {
  const subs = (syllabusByCode(m.levels[0].code)?.topics ?? []).flatMap((t) => t.subs);
  return Object.fromEntries(
    [...new Set(DATA[m.id].map((q) => q.sub))].map((num) => [num, { name: plain(subs.find((s) => s.num === num)?.name ?? num), hrefs: m.levels.map((l) => topicalHrefFor(l.code, num)) }]),
  );
}

/** What an A needed on the old Paper 1, from 2022 on: [lowest percent, highest percent]. */
export function oldGradeA(m: Mock): [number, number] | null {
  const g = (meta as unknown as { g: Record<string, [string[], Record<string, number[]>]> }).g;
  const out: number[] = [];
  for (const [key, [grades, papers]] of Object.entries(g)) {
    if (!m.levels.some((l) => key.startsWith(`${l.code}_`)) || Number(key.slice(-2)) < 22) continue;
    const at = grades.indexOf("A");
    for (const [pv, row] of Object.entries(papers)) if (pv.startsWith("1") && at >= 0 && row[at + 1] > 0) out.push((100 * row[at + 1]) / row[0]);
  }
  return out.length ? [Math.round(Math.min(...out)), Math.round(Math.max(...out))] : null;
}
