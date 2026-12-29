/**
 * What the site knows about each question on one paper: where it starts on the
 * question paper, where its answer starts in the mark scheme, its topic, what
 * the examiner said about it, its marks and its worked solution; for multiple
 * choice, the picture or wording and where the written reason is. Server only:
 * it reads the big data files.
 *
 * Checked by scripts/check-paper-guide.ts.
 */
import meta from "@/lib/past-paper-meta.json";
import uncut from "@/lib/paper-uncut.json";
import marks from "@/lib/question-marks.json";
import reasonIndex from "@/public/mcq-reasons/index.json";
import { EXAMINER_REPORTS } from "@/lib/examiner-reports";
import { paperQuestions } from "@/lib/paper-seo";
import { answerKey, fileName, pageCount, pageUrl, sessionKey, type Paper, type PastPaperSyllabus } from "@/lib/past-papers";
import { questionHref, questionPagesFor } from "@/lib/question-pages";
import { typedFor } from "@/lib/topic-page";
import { topicalFor, type QuestionText, type Seg } from "@/lib/topical";

const MARKS = marks as Record<string, number[]>;
/** A topic page's address → the file with its reasons. */
const WHY = new Map(Object.values(reasonIndex as Record<string, Array<{ file: string; reasons: boolean; all?: string }>>).flatMap((list) => list.flatMap((t) => (t.reasons && t.all ? [[t.all, t.file] as const] : []))));
const M = meta as unknown as {
  q: Record<string, number[][]>;
  w: Record<string, Array<[number, number[][]]>>;
  m: Record<string, number>;
};

export interface GuideNote {
  /** "3(a)" */
  part: string;
  issue: string;
  fix: string;
}

export interface GuideQuestion {
  n: number;
  /** Question paper: [page, how far down it as a fraction of the page height]. */
  qp: [page: number, top: number] | null;
  /** The mark scheme page its answer starts on; null when that page is not certain. */
  ms: number | null;
  /** `count` is how many past questions of this kind the topic has; `why` the small file with the reasons behind its multiple choice answers. */
  topic: { name: string; href: string; count: number; why?: string } | null;
  notes: GuideNote[];
  /** The question's own page with a worked solution. */
  solved: string | null;
  /** Known only where it is certain (scripts/build-question-marks.mjs, or a worked solution). */
  marks: number | null;
  /** Multiple choice: the question cut out of the page, and its wording where that is typed. */
  seg?: Seg;
  text?: QuestionText;
}

/**
 * Answers come in question order, so their pages never go down. Keeps the
 * longest run that never goes down and drops the rest (null). Where two runs
 * are equally long, the pages they disagree on are dropped too: a question
 * without a page gets no jump, never a wrong one.
 */
export function risingPages(pages: Array<number | null>): Array<number | null> {
  const at = pages.flatMap((p, i) => (p == null ? [] : [{ i, p }]));
  const before = at.map(() => 1);
  const after = at.map(() => 1);
  for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (at[j].p <= at[i].p) before[i] = Math.max(before[i], before[j] + 1);
  for (let i = at.length - 1; i >= 0; i--) for (let j = i + 1; j < at.length; j++) if (at[j].p >= at[i].p) after[i] = Math.max(after[i], after[j] + 1);
  const best = Math.max(0, ...before);
  const onBest = at.map((_, i) => before[i] + after[i] - 1 === best);
  const rivals = new Map<number, number>();
  onBest.forEach((on, i) => on && rivals.set(before[i], (rivals.get(before[i]) ?? 0) + 1));
  const out = pages.map(() => null as number | null);
  at.forEach(({ i, p }, k) => {
    if (onBest[k] && rivals.get(before[k]) === 1) out[i] = p;
  });
  return out;
}

/** The examiner's notes on one question. Only when the report section covers this variant alone: a shared section's numbers may belong to another variant. */
function notesFor(p: Paper) {
  const report = EXAMINER_REPORTS.find((r) => r.code === p.code && r.series === sessionKey(p.session));
  const section = report?.papers.find((x) => x.variants.includes(p.pv));
  const rows = section?.variants.length === 1 ? section.questions : [];
  return (n: number): GuideNote[] => rows.filter((q) => q.q === String(n) || q.q.startsWith(`${n}(`)).map((q) => ({ part: q.q, issue: q.issue, fix: q.fix }));
}

export function paperGuide(s: PastPaperSyllabus, p: Paper): GuideQuestion[] {
  const mcq = p.mcq ? M.q[p.key] : undefined;
  const starts: Array<[n: number, seg: number[] | undefined]> = mcq ? mcq.map((seg, i) => [i + 1, seg]) : (M.w[p.key] ?? []).map(([n, segs]) => [n, segs[0]]);
  if (!starts.length) return [];

  const last = p.ms ? pageCount(fileName(p.code, p.session, "ms", p.pv)) : 0;
  const answers = risingPages(
    starts.map(([n]) => {
      const page = mcq ? undefined : M.m[`${p.key}#${n}`];
      return page && page <= last ? page : null;
    }),
  );
  const topics = new Map(paperQuestions(s, p).map((r) => [r.n, r.topics[0]] as const));
  const kind = mcq ? "mcq" : "written";
  const counts = new Map(topicalFor(s.code).map((e) => [e.sub.num, e.questions.filter((q) => q.kind === kind).length] as const));
  const solved = new Map(questionPagesFor(p).map((q) => [q.n, q] as const));
  const notes = notesFor(p);
  const key = answerKey(p);
  const paperName = fileName(p.code, p.session, "qp", p.pv);

  return starts.map(([n, seg], i) => {
    const topic = topics.get(n);
    const page = solved.get(n);
    const why = mcq && topic ? WHY.get(topic.href) : undefined;
    const text = mcq ? typedFor(`${p.key}#${n}`) : undefined;
    return {
      n,
      qp: seg ? [seg[0], seg[1]] : null,
      ms: answers[i],
      topic: topic ? { name: topic.name, href: topic.href, count: counts.get(topic.num) ?? 0, ...(why ? { why } : {}) } : null,
      notes: notes(n),
      solved: page ? questionHref(page) : null,
      marks: page?.marks ?? (mcq ? null : (MARKS[p.key]?.[i] ?? null)),
      ...(mcq && key && seg ? { seg: { img: pageUrl(paperName, seg[0]), t: seg[1], b: seg[2], r: seg[3] ?? 1.414 } } : {}),
      ...(text ? { text } : {}),
    };
  });
}

const UNCUT = new Set<string>(uncut);
/** True when a file's side margins are empty, so a phone can leave them out. Built by scripts/check-page-margins.mjs. */
export const marginsFree = (name: string) => !UNCUT.has(name);
