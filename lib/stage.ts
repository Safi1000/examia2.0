import { PAST_PAPER_SYLLABI, paperNumbers, papersFor, type Paper, type PaperSession, type PastPaperSyllabus } from "@/lib/past-papers";
import { paperNumberData, type PaperNumberData } from "@/lib/paper-number";
import { SESSIONS, THRESHOLDS, type SyllabusThresholds } from "@/lib/grade-thresholds";
import { gradeShown } from "@/lib/threshold-pages";
import { repeatedTopics, type RepeatRow } from "@/lib/repeated-topics";
import { EXAM_PAPERS, type ExamPaper } from "@/lib/exam-dates";
import { EXAMINER_REPORTS, type ExaminerReport, type ReportPaper } from "@/lib/examiner-reports";
import { fitDescription } from "@/lib/topic-seo";

/**
 * The AS Level half and the A2 half of an A Level syllabus, each on its own page:
 * "AS Level Accounting past papers" is Papers 1 and 2 of 9706, "A2 Accounting
 * past papers" is Papers 3 and 4. Every figure is read from the checked data
 * files (papers, Cambridge's threshold tables, topic tags, examiner report
 * notes, the exam timetable); nothing here is written by hand.
 */

export type StageId = "as" | "a2";

export interface Stage {
  id: StageId;
  /** URL part: "as-level". */
  slug: string;
  /** Paper numbers sat at this stage. */
  nums: string[];
  /** "AS Level" / "A2", as students say it. */
  word: string;
  /** The qualification whose overall thresholds this stage's students are graded on. */
  qualification: "AS Level" | "A Level";
  /** The level key of the exam timetable. */
  exam: "AS" | "A2";
  /** The level name articles are filed under. */
  articleLevel: "AS Level" | "A2 Level";
}

export const STAGES: Stage[] = [
  { id: "as", slug: "as-level", nums: ["1", "2"], word: "AS Level", qualification: "AS Level", exam: "AS", articleLevel: "AS Level" },
  { id: "a2", slug: "a2-level", nums: ["3", "4"], word: "A2", qualification: "A Level", exam: "A2", articleLevel: "A2 Level" },
];

/** The day the stage pages went live, so the sitemap never dates them earlier than they existed. */
export const STAGES_PUBLISHED = "2026-11-29";

/** Only the three AS and A Level syllabuses are split into stages. */
export const hasStages = (s: PastPaperSyllabus) => s.level === "AS and A Level";
/** /past-papers/a-level-accounting-9706/as-level */
export const stageHref = (slug: string, stage: Stage) => `/past-papers/${slug}/${stage.slug}`;
export const stageBySlug = (s: PastPaperSyllabus, slug: string) => (hasStages(s) ? (STAGES.find((x) => x.slug === slug) ?? null) : null);
/** The stage a paper number belongs to, for the three A Level syllabuses. */
export const stageOfPaper = (s: PastPaperSyllabus, num: string) => (hasStages(s) ? (STAGES.find((x) => x.nums.includes(num)) ?? null) : null);
/** "AS Level Accounting" / "A2 Accounting". */
export const stageName = (s: PastPaperSyllabus, stage: Stage) => `${stage.word} ${s.subject}`;
/** "Papers 1 and 2". */
export const stagePapers = (stage: Stage) => `Papers ${stage.nums.join(" and ")}`;

/** Every stage page: [syllabus, stage]. */
export function stagePages(): Array<{ s: PastPaperSyllabus; stage: Stage }> {
  return PAST_PAPER_SYLLABI.filter(hasStages).flatMap((s) => STAGES.map((stage) => ({ s, stage })));
}

export interface StageMark {
  session: string;
  variant: string;
  mark: number;
  max: number;
  source: string;
}

export interface StageSeries {
  x: PaperSession;
  /** This stage's papers in the series, grouped by paper number. */
  groups: Array<{ num: string; papers: Paper[] }>;
}

export interface StageData {
  stage: Stage;
  /** One entry per paper number of the stage, in order. */
  numbers: PaperNumberData[];
  papers: Paper[];
  series: StageSeries[];
  firstYear: number;
  lastYear: number;
  allMs: boolean;
  /** Cambridge's overall thresholds for the qualification this stage is graded on. */
  overall: {
    t: SyllabusThresholds;
    /** The top grade as the threshold pages print it: "a" at AS Level, "A*" at A Level. */
    grade: string;
    key: string;
    /** Session names, newest first. */
    sessions: string[];
    variants: string[];
    marks: StageMark[];
    low: StageMark[];
    high: StageMark[];
  } | null;
  /** Topics this stage's papers test most, with the split by paper. */
  topics: {
    rows: Array<{ r: RepeatRow; q: number; by: Array<{ num: string; q: number }> }>;
    all: number;
    questions: number;
    /** Paper numbers of the stage that are sorted by topic. */
    nums: string[];
  } | null;
  /** The newest examiner report with notes on this stage's papers. */
  report: { r: ExaminerReport; sections: Array<{ sec: ReportPaper; index: number }> } | null;
  /** This stage's papers in the next exam series, in date order. */
  exams: ExamPaper[];
}

const cache = new Map<string, StageData>();

export function stageData(s: PastPaperSyllabus, stage: Stage): StageData {
  const hit = cache.get(`${s.code}/${stage.id}`);
  if (hit) return hit;
  const nums = paperNumbers(s.code)
    .map((p) => p.num)
    .filter((n) => stage.nums.includes(n));
  const numbers = nums.map((n) => paperNumberData(s, n));
  const papers = papersFor(s.code).filter((p) => nums.includes(p.num));
  const series: StageSeries[] = [];
  for (const p of papers) {
    let g = series.find((o) => o.x === p.session);
    if (!g) series.push((g = { x: p.session, groups: [] }));
    const n = g.groups.find((o) => o.num === p.num);
    if (n) n.papers.push(p);
    else g.groups.push({ num: p.num, papers: [p] });
  }

  const t = THRESHOLDS.find((x) => x.code === s.code && x.qualification === stage.qualification) ?? null;
  let overall: StageData["overall"] = null;
  if (t) {
    const sessions = SESSIONS.filter((x) => t.sessions[x]);
    const key = sessions.length ? Object.keys(Object.values(t.sessions[sessions[0]].variants)[0].thresholds)[0] : "";
    const marks: StageMark[] = sessions.flatMap((session) =>
      Object.entries(t.sessions[session].variants)
        .filter(([, v]) => typeof v.thresholds[key] === "number")
        .map(([variant, v]) => ({ session, variant, mark: v.thresholds[key], max: v.max, source: t.sessions[session].source })),
    );
    if (marks.length) {
      const lo = Math.min(...marks.map((m) => m.mark));
      const hi = Math.max(...marks.map((m) => m.mark));
      overall = {
        t,
        grade: gradeShown(t.qualification, key),
        key,
        sessions,
        variants: [...new Set(marks.map((m) => m.variant))].sort(),
        marks,
        low: marks.filter((m) => m.mark === lo),
        high: marks.filter((m) => m.mark === hi),
      };
    }
  }

  const rt = repeatedTopics(s);
  const sorted = nums.filter((n) => rt.scopes.some((x) => x.id === n));
  const rows = rt.rows
    .map((r) => ({ r, by: sorted.map((num) => ({ num, q: r.by[num]?.q ?? 0 })) }))
    .map((x) => ({ ...x, q: x.by.reduce((a, b) => a + b.q, 0) }))
    .filter((x) => x.q > 0)
    .toSorted((a, b) => b.q - a.q);

  // The newest report that says anything about this stage's papers (the list is newest first).
  const report =
    EXAMINER_REPORTS.filter((r) => r.code === s.code)
      .map((r) => ({ r, sections: r.papers.map((sec, index) => ({ sec, index })).filter(({ sec }) => sec.variants.some((v) => nums.includes(v.slice(0, -1)))) }))
      .find((x) => x.sections.length > 0) ?? null;

  const out: StageData = {
    stage,
    numbers,
    papers,
    series,
    firstYear: Math.min(...papers.map((p) => p.session.y)),
    lastYear: Math.max(...papers.map((p) => p.session.y)),
    allMs: papers.every((p) => p.ms),
    overall,
    topics: sorted.length && rows.length ? { rows: rows.slice(0, 10), all: rows.length, questions: sorted.reduce((n, num) => n + (rt.scopes.find((x) => x.id === num)?.questions ?? 0), 0), nums: sorted } : null,
    report,
    exams: EXAM_PAPERS.filter((p) => p.level === stage.exam && p.subject === s.subject && p.codes.startsWith(s.code)),
  };
  cache.set(`${s.code}/${stage.id}`, out);
  return out;
}

/** "AS Level Accounting Past Papers: 9706 Papers 1 and 2", within 60 characters. */
export function stageTitle(s: PastPaperSyllabus, stage: Stage): string {
  const options = [
    `${stageName(s, stage)} Past Papers: ${s.code} ${stagePapers(stage)}${stage.id === "a2" ? " (A Level)" : ""}`,
    `${stageName(s, stage)} Past Papers: ${s.code} ${stagePapers(stage)}`,
    `${stageName(s, stage)} Past Papers ${s.code}`,
  ];
  return options.find((o) => o.length <= 60) ?? options.at(-1)!;
}

/** Opens with the words the student typed, then this stage's own figures: 140 to 158 characters. */
export function stageDescription(s: PastPaperSyllabus, stage: Stage): string {
  const d = stageData(s, stage);
  const years = d.firstYear === d.lastYear ? `${d.firstYear}` : `${d.firstYear} to ${d.lastYear}`;
  const split = d.numbers.map((n) => `${n.papers.length} Paper ${n.num}`).join(" and ");
  const head = `${stageName(s, stage)} past papers: ${split} papers of ${s.code}${d.allMs ? " with mark schemes" : ""}, ${years}.`;
  const o = d.overall;
  const grade = !o
    ? ""
    : o.low[0].mark === o.high[0].mark
      ? ` Grade ${o.grade} has needed ${o.low[0].mark} out of ${o.t.max}.`
      : ` Grade ${o.grade} has needed ${o.low[0].mark} to ${o.high[0].mark} out of ${o.t.max}.`;
  const extras = d.topics && d.report ? " Topics tested most and examiner mistakes." : d.topics ? " See the topics tested most." : d.report ? " Examiner mistakes included." : "";
  return fitDescription([
    `${head}${grade}${extras} Free, no ads.`,
    `${head}${grade}${extras} Free.`,
    `${head}${grade}${extras}`,
    `${head}${grade} Free to read and print, no ads.`,
    `${head}${grade} Free, no ads.`,
    `${head}${grade}`,
    `${head} Free to read and print, no ads.`,
  ]);
}
