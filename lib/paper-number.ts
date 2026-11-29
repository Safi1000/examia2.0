import {
  PAST_PAPER_SYLLABI,
  paperNumbers,
  papersFor,
  sessionLabel,
  thresholdsFor,
  type ComponentThresholds,
  type Paper,
  type PaperSession,
  type PastPaperSyllabus,
} from "@/lib/past-papers";
import { EXAMINER_REPORTS, type ExaminerReport, type ReportPaper } from "@/lib/examiner-reports";
import { ranked, repeatedTopics, type RepeatRow } from "@/lib/repeated-topics";
import { fitDescription } from "@/lib/topic-seo";

/**
 * One paper number of one syllabus ("9706 Paper 3"): every paper of that number,
 * the top grade's mark in every series and variant, the topics it tests most and
 * the newest examiner report notes for it. Every figure is read from the checked
 * data files; nothing here is written by hand.
 */

/** URL part of a paper number page: "paper-3". */
export const paperNumberSlug = (num: string) => `paper-${num}`;
/** /past-papers/a-level-accounting-9706/paper-3 */
export const paperNumberHref = (slug: string, num: string) => `/past-papers/${slug}/${paperNumberSlug(num)}`;
/** The paper number a "paper-3" address stands for, when the syllabus has that paper. */
export const paperNumberBySlug = (s: PastPaperSyllabus, slug: string) => paperNumbers(s.code).find((p) => paperNumberSlug(p.num) === slug)?.num ?? null;

/** Papers 1 and 2 of the three A Level syllabuses are sat at AS Level, Papers 3 and 4 at A Level. */
export const paperStage = (s: PastPaperSyllabus, num: string): "AS Level" | "A Level" | null =>
  s.level !== "AS and A Level" ? null : num === "1" || num === "2" ? "AS Level" : "A Level";

export const subjectWord = (s: PastPaperSyllabus) => (s.subject === "Business" && s.level !== "AS and A Level" ? "Business Studies" : s.subject);

export interface NumberMark {
  paper: Paper;
  t: ComponentThresholds;
  /** The top grade's minimum mark on this paper. */
  mark: number;
  /** That mark as a share of the paper, 0 to 100, rounded. */
  pct: number;
}

export interface NumberSeries {
  x: PaperSession;
  papers: Paper[];
  marks: NumberMark[];
}

export interface PaperNumberData {
  num: string;
  /** The paper's name on its newest question paper: "Financial Accounting". */
  title: string | null;
  stage: "AS Level" | "A Level" | null;
  /** Length and total of the newest papers. */
  minutes: number | null;
  total: number | null;
  mcq: boolean;
  /** Newest first. */
  papers: Paper[];
  series: NumberSeries[];
  /** Variant digits that exist for this paper: ["1", "2", "3"]. */
  variants: string[];
  /** The top grade ("A"). */
  grade: string | null;
  marks: NumberMark[];
  /** The total every paper shares, or null when the paper's total has changed over the years. */
  sameTotal: number | null;
  /**
   * Papers with the lowest and highest top grade mark, newest first. Where the
   * paper's total has changed, only papers out of today's total are compared
   * (`counted` of them), so a mark out of 75 is never set against one out of 150.
   */
  low: NumberMark[];
  high: NumberMark[];
  counted: number;
  /** When the paper's length or total changed: the first series of today's format and what it was before. */
  change: { from: PaperSession; minutes: number; total: number } | null;
  /** Topics this paper tests most, when its questions are sorted by topic. */
  topics: { rows: Array<{ r: RepeatRow; q: number; series: number }>; all: number; questions: number; series: number } | null;
  /** Examiner report pages with a section on this paper, newest first. */
  reports: Array<{ r: ExaminerReport; sections: Array<{ sec: ReportPaper; index: number }> }>;
  firstYear: number;
  lastYear: number;
  allMs: boolean;
}

const cache = new Map<string, PaperNumberData>();

export function paperNumberData(s: PastPaperSyllabus, num: string): PaperNumberData {
  const hit = cache.get(`${s.code}/${num}`);
  if (hit) return hit;
  const papers = papersFor(s.code).filter((p) => p.num === num);
  const series: NumberSeries[] = [];
  for (const p of papers) {
    const g = series.find((o) => o.x === p.session);
    if (g) g.papers.push(p);
    else series.push({ x: p.session, papers: [p], marks: [] });
  }

  const first = papers.map(thresholdsFor).find((t) => t && t.grades.length);
  const grade = first?.grades[0][0] ?? null;
  const marks: NumberMark[] = [];
  for (const g of series)
    for (const paper of g.papers) {
      const t = thresholdsFor(paper);
      const mine = t?.grades.find(([letter]) => letter === grade);
      if (!t || !mine) continue;
      const row = { paper, t, mark: mine[1], pct: Math.round((mine[1] / t.max) * 100) };
      g.marks.push(row);
      marks.push(row);
    }
  const totals = [...new Set(marks.map((r) => r.t.max))];

  // Today's format is the newest paper's; a change is reported only when it is one clean switch.
  const known = papers.filter((p) => p.minutes && p.marks);
  const now = known[0] ?? null;
  const isNow = (p: Paper) => !!now && p.minutes === now.minutes && p.marks === now.marks;
  const firstOld = known.findIndex((p) => !isNow(p));
  const old = firstOld > 0 ? known.slice(firstOld) : [];
  const oneOld = old.length > 0 && old.every((p) => p.minutes === old[0].minutes && p.marks === old[0].marks);
  const change = oneOld ? { from: known[firstOld - 1].session, minutes: old[0].minutes!, total: old[0].marks! } : null;
  const compared = totals.length === 1 ? marks : marks.filter((r) => r.t.max === now?.marks);
  const lowest = Math.min(...compared.map((r) => r.mark));
  const highest = Math.max(...compared.map((r) => r.mark));

  const rt = repeatedTopics(s);
  const scope = rt.scopes.find((x) => x.id === num);
  const rows = scope ? ranked(rt.rows, num) : [];

  const out: PaperNumberData = {
    num,
    title: papers[0]?.title ?? null,
    stage: paperStage(s, num),
    minutes: now?.minutes ?? null,
    total: now?.marks ?? null,
    mcq: papers[0]?.mcq ?? false,
    papers,
    series,
    variants: [...new Set(papers.map((p) => p.pv.slice(-1)))].sort(),
    grade,
    marks,
    sameTotal: totals.length === 1 ? totals[0] : null,
    low: compared.filter((r) => r.mark === lowest),
    high: compared.filter((r) => r.mark === highest),
    counted: compared.length,
    change,
    topics: scope && rows.length ? { rows: rows.slice(0, 10).map((r) => ({ r, q: r.by[num].q, series: r.by[num].series })), all: rows.length, questions: scope.questions, series: scope.series } : null,
    reports: EXAMINER_REPORTS.filter((r) => r.code === s.code)
      .map((r) => ({ r, sections: r.papers.map((sec, index) => ({ sec, index })).filter(({ sec }) => sec.variants.some((v) => v.slice(0, -1) === num)) }))
      .filter((x) => x.sections.length > 0),
    firstYear: Math.min(...papers.map((p) => p.session.y)),
    lastYear: Math.max(...papers.map((p) => p.session.y)),
    allMs: papers.every((p) => p.ms),
  };
  cache.set(`${s.code}/${num}`, out);
  return out;
}

/** Every paper number page: [syllabus, "3"]. */
export function paperNumberPages(): Array<{ s: PastPaperSyllabus; num: string }> {
  return PAST_PAPER_SYLLABI.flatMap((s) => paperNumbers(s.code).map((p) => ({ s, num: p.num })));
}

/** "Financial Accounting" with the level in front once: "A Level Financial Accounting" (9708 already prints "AS Level Multiple Choice"). */
export function stagedTitle(d: PaperNumberData): string {
  const t = d.title ?? "";
  if (!d.stage) return t;
  return t.startsWith(d.stage) ? t : `${d.stage} ${t}`.trim();
}

/** "9706 Paper 3 Past Papers: A Level Financial Accounting", within 60 characters. */
export function paperNumberTitle(s: PastPaperSyllabus, num: string): string {
  const d = paperNumberData(s, num);
  const base = `${s.code} Paper ${num} Past Papers`;
  const level = d.stage ?? s.level;
  const bare = d.stage && d.title?.startsWith(d.stage) ? d.title.slice(d.stage.length).trim() : (d.title ?? "");
  const options = [
    bare && !bare.includes(s.subject) ? `${base}: ${level} ${subjectWord(s)} ${bare}` : "",
    bare ? `${base}: ${level} ${bare}` : "",
    bare ? `${base}: ${bare}` : "",
    `${base} and Mark Schemes`,
  ].filter(Boolean);
  return options.find((o) => o.length <= 60) ?? options.at(-1)!;
}

/** Opens with the code and paper the student typed, then this paper's own figures: 140 to 158 characters. */
export function paperNumberDescription(s: PastPaperSyllabus, num: string): string {
  const d = paperNumberData(s, num);
  const years = d.firstYear === d.lastYear ? `${d.firstYear}` : `${d.firstYear} to ${d.lastYear}`;
  const name = stagedTitle(d);
  const head = `${s.code} Paper ${num}${name ? ` (${name})` : ""}: all ${d.papers.length} ${subjectWord(s)} past papers${d.allMs ? " with mark schemes" : ""}, ${years}.`;
  const lo = d.low[0];
  const hi = d.high[0];
  const grade =
    !d.grade || !lo || !hi
      ? ""
      : d.sameTotal
        ? lo.mark === hi.mark
          ? ` Grade ${d.grade} has needed ${lo.mark} out of ${d.sameTotal}.`
          : ` Grade ${d.grade} has needed ${lo.mark} to ${hi.mark} out of ${d.sameTotal}.`
        : ` Grade ${d.grade} has needed ${lo.mark} to ${hi.mark} out of ${lo.t.max} since ${d.change?.from.y ?? lo.paper.session.y}.`;
  const extras = d.topics && d.reports.length ? " Most tested topics and examiner mistakes." : d.topics ? " See the topics tested most." : d.reports.length ? " Examiner mistakes included." : "";
  return fitDescription([
    `${head}${grade}${extras} Free, no ads.`,
    `${head}${grade}${extras} Free.`,
    `${head}${grade}${extras}`,
    `${head}${grade} Free to read and print, no ads.`,
    `${head}${grade} Free, no ads.`,
    `${head}${grade}`,
    `${head}${grade.replace(" has needed ", " needed ")}`,
    `${head} Free to read and print, no ads.`,
  ]);
}

/** "February/March 2023" for the note on a format change. */
export const changeLabel = (d: PaperNumberData) => (d.change ? sessionLabel(d.change.from) : null);
