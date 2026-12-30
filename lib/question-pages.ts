/**
 * One page per past paper question (/past-papers/<syllabus>/<paper>/question-<n>).
 *
 * Only questions with enough checked content get a page. Tier 1 (live now):
 * questions with a full worked solution in lib/worked-solutions.json. Questions
 * with only a topic tag and an answer letter get NO page: a page that thin is
 * the mass-made kind Google demotes. Add a tier by widening `QUESTION_PAGES`.
 */
import meta from "@/lib/past-paper-meta.json";
import tags from "@/lib/past-paper-tags.json";
import solutions from "@/lib/worked-solutions.json";
import typed from "@/lib/question-text.json";
import { EXAMINER_REPORTS, reportForPaper, type ReportQuestion } from "@/lib/examiner-reports";
import {
  PAST_PAPER_SYLLABI,
  SERIES_NAME,
  fileName,
  pageUrl,
  paperHref,
  papersFor,
  type Paper,
  type PastPaperSyllabus,
} from "@/lib/past-papers";
import { topicalFor, type Seg } from "@/lib/topical";

type Meta = { w: Record<string, Array<[number, number[][]]>>; m: Record<string, number> };
const M = meta as unknown as Meta;
const T = tags as unknown as Record<string, string[]>;

type Span = { t: string; b?: number };
export type SolutionBlock =
  | { k: "p"; t: Span[] }
  | { k: "ol" | "ul"; items: { t: Span[]; sub: Span[][] }[] }
  | { k: "table"; head: Span[][]; rows: { c: Span[][]; total: number }[] };
export type SolutionPart = { label: string; title: string; marks: number; blocks: SolutionBlock[] };
type SolutionQuestion = { title: string; marks: number; parts: SolutionPart[] };
/** The question typed out from the paper (lib/question-text.json): the opening, then each part's own wording. */
export type QuestionBlock = SolutionBlock | { k: "dated"; month: string; rows: [string, string][] };
export type TypedPart = { before: QuestionBlock[]; ask: Span[]; /** Several answer grids for one part (e.g. capital and current accounts). */ layouts?: NonNullable<TypedPart["layout"]>[]; layout?: { title: string; head: string[]; rows: string[][]; /** Two sides (debit, credit): the column where the second starts. */ split?: number; sides?: [string, string] } };
export type TypedQuestion = { stem: QuestionBlock[]; parts: Record<string, TypedPart> };
const TYPED = (typed as unknown as { q: Record<string, TypedQuestion> }).q;

const SOLVED = solutions as unknown as Record<string, { total: number; questions: SolutionQuestion[] }>;

/**
 * Only the first ten solved papers have a page per question. Later solutions stay
 * on their paper's page: a second page with the same words is the near copy
 * Google marks down (30 Dec 2026, after the fall of 28 Dec).
 */
const PAGED = new Set(["9706_m25_32", "9706_w25_22", "9706_s23_21", "9706_s25_32", "9706_s24_22", "9706_s22_32", "0452_w25_22", "0452_s25_22", "0452_w24_21", "0452_w24_22"]);

export interface QuestionPage {
  s: PastPaperSyllabus;
  p: Paper;
  /** Question number on the paper. */
  n: number;
  /** "0452_s25_22#1" */
  id: string;
  /** "Kadima's cash book" (the worked solution's name, without "Question 1:"). */
  name: string;
  marks: number;
  parts: SolutionPart[];
  /** The cut-out question from the paper; empty where the paper has no crop data (A Level Paper 3). */
  segs: Seg[];
  /** Mark scheme page where this question's answers start. */
  msPage: number | null;
  /** Question paper page the question starts on. */
  qpPage: number | null;
  topics: Array<{ num: string; name: string; href: string }>;
  /** The question typed out, where it has been (else the page shows the cut-out). */
  text: TypedQuestion | null;
  /** Exam minutes this question is worth: the paper's time shared by marks. */
  minutes: number | null;
  /** Examiner report notes on this question's parts. */
  report: { href: string; label: string; notes: ReportQuestion[] } | null;
}

export const questionSlug = (n: number) => `question-${n}`;
export const questionHref = (q: { s: PastPaperSyllabus; p: Paper; n: number }) => `${paperHref(q.s.slug, q.p)}/${questionSlug(q.n)}`;

const stripNumber = (title: string) => title.replace(/^Question\s+\d+\s*:\s*/i, "").trim();

function reportNotes(p: Paper, n: number) {
  const r = reportForPaper(p);
  if (!r) return null;
  const series = `${p.session.s}${String(p.session.y).slice(2)}`;
  const full = EXAMINER_REPORTS.find((x) => x.code === p.code && x.series === series);
  const sec = full?.papers.find((x) => x.variants.includes(p.pv));
  const notes = (sec?.questions ?? []).filter((q) => q.q === String(n) || q.q.startsWith(`${n}(`));
  return { href: r.href, label: r.label, notes };
}

function build(): QuestionPage[] {
  const out: QuestionPage[] = [];
  for (const s of PAST_PAPER_SYLLABI) {
    const subs = new Map(topicalFor(s.code).map((e) => [e.sub.num, e] as const));
    for (const p of papersFor(s.code)) {
      const solved = PAGED.has(p.key) ? SOLVED[p.key] : undefined;
      if (!solved) continue;
      const name = fileName(p.code, p.session, "qp", p.pv);
      const crops = new Map(M.w?.[p.key] ?? []);
      solved.questions.forEach((q, i) => {
        const n = Number(q.title.match(/^Question\s+(\d+)/i)?.[1] ?? i + 1);
        const id = `${p.key}#${n}`;
        const segs = (crops.get(n) ?? []).map(([page, t, b]) => ({ img: pageUrl(name, page), t, b, r: 1.414 }));
        const topics = (T[id] ?? [])
          .slice(0, 2)
          .map((num) => subs.get(num))
          .filter((e): e is NonNullable<typeof e> => !!e)
          .map((e) => ({ num: e.sub.num, name: e.sub.name, href: `/past-papers/${s.slug}/topics/${e.slug}` }));
        out.push({
          s,
          p,
          n,
          id,
          name: stripNumber(q.title),
          marks: q.marks,
          parts: q.parts,
          segs,
          msPage: M.m?.[id] ?? null,
          qpPage: crops.get(n)?.[0]?.[0] ?? null,
          topics,
          report: reportNotes(p, n),
          text: TYPED[id] ?? null,
          minutes: p.minutes && p.marks ? Math.round((p.minutes * q.marks) / p.marks) : null,
        });
      });
    }
  }
  return out;
}

export const QUESTION_PAGES: QuestionPage[] = build();

export const questionPage = (slug: string, paper: string, q: string) =>
  QUESTION_PAGES.find((x) => x.s.slug === slug && x.p.slug === paper && questionSlug(x.n) === q) ?? null;

export const questionPagesFor = (p: Paper) => QUESTION_PAGES.filter((x) => x.p.key === p.key);

/** Short series name for titles: "May/June 2025". */
const seriesWords = (p: Paper) => `${SERIES_NAME[p.session.s]} ${p.session.y}`;

/** What the question is about, for the title: its main topic, else the worked solution's name. */
const subject = (q: QuestionPage) => q.topics[0]?.name ?? q.name;

/** "0452/22 May/June 2025 Q1 Books of Prime Entry: Worked Answer", shortened to fit 60 characters. */
export function questionTitle(q: QuestionPage): string {
  const code = `${q.p.code}/${q.p.pv}`;
  const short = `${q.p.session.s.toUpperCase()}${String(q.p.session.y).slice(2)}`;
  const tries = [
    `${code} ${seriesWords(q.p)} Q${q.n} ${subject(q)}: Worked Answer`,
    `${code} ${seriesWords(q.p)} Q${q.n} ${subject(q)}`,
    `${code} ${short} Q${q.n} ${subject(q)}: Worked Answer`,
    `${code} ${seriesWords(q.p)} Question ${q.n}: Worked Answer`,
  ];
  return tries.find((t) => t.length <= 60) ?? tries[tries.length - 1];
}

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** 140 to 158 characters: the question's marks and parts, then what the page gives. */
export function questionDescription(q: QuestionPage): string {
  const head = `Question ${q.n} of ${q.p.code}/${q.p.pv}, ${seriesWords(q.p)}, ${q.marks} marks`;
  const tail = q.report?.notes.length ? "Every part worked, where each mark goes and the mistakes examiners saw." : "Every part worked step by step, with where each mark goes.";
  const parts = q.parts.map((x) => lower(x.title));
  for (let k = parts.length; k > 0; k--) {
    const d = `${head}: ${parts.slice(0, k).join("; ")}. ${tail}`;
    if (d.length <= 158) return d;
  }
  // No room for even one part's name. Search results show about 120 to 160 letters, so a short line says one thing more.
  const d = `${head}. ${tail}`;
  return d.length < 120 ? `${d} The full worked answer is free.` : d;
}

/** Other questions on the same main topic with their own page, newest first. */
export function moreOnTopic(q: QuestionPage, max = 3): QuestionPage[] {
  const main = q.topics[0]?.num;
  if (!main) return [];
  return QUESTION_PAGES.filter((x) => x !== q && x.s.code === q.s.code && x.topics.some((t) => t.num === main))
    .sort((a, b) => b.p.session.y - a.p.session.y || b.p.session.s.localeCompare(a.p.session.s))
    .slice(0, max);
}
