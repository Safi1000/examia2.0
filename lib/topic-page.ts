/**
 * What a topic page adds to its own questions, looked up on the server so the
 * big files never reach a phone. Multiple choice: the typed wording, which
 * printed copies are the same question (lib/past-paper-dups.json) and which
 * answers have a written reason (public/mcq-reasons). Written: which mark scheme
 * pages hold its answers, its worked answer, and what else it is about.
 */
import dups from "@/lib/past-paper-dups.json";
import meta from "@/lib/past-paper-meta.json";
import starts from "@/lib/topic-scheme-starts.json";
import { pageCount, pageRatios } from "@/lib/past-papers";
import { QUESTION_PAGES, questionHref } from "@/lib/question-pages";
import { lowerName } from "@/lib/topic-seo";
import { topicReasons } from "@/lib/topic-rules";
import { typedFor } from "@/lib/topic-typed";
import { tagsOf, topicalFor, type PageQuestion, type SchemePages, type TopicalQuestion } from "@/lib/topical";

/** Other parts of the site take it from here. */
export { typedFor };

const SAME = (dups as { d: Record<string, string> }).d;
const M = meta as unknown as { w: Record<string, Array<[number, number[][]]>>; m: Record<string, number> };
const WORKED = new Map(QUESTION_PAGES.map((q) => [q.id, questionHref(q)]));

/**
 * Where each question's answers start was worked out by a script. Every start was then compared
 * with the words of the mark scheme itself: `fix` holds the pages that were wrong, `doubt` the
 * ones the words did not confirm, which keep a plain link to the whole mark scheme.
 */
const FIX = starts.fix as Record<string, number>;
const DOUBT = new Set(starts.doubt);
const startOf = (id: string): number | undefined => FIX[id] ?? (DOUBT.has(id) ? undefined : M.m[id]);

/**
 * The mark scheme pages for one question: from the page its answers start on to the page the next
 * question starts on, or the last page. Undefined unless the start is known, no other question
 * shares it, and the next question starts later.
 */
function schemeFor(id: string): SchemePages | undefined {
  const [paper, n] = id.split("#");
  const name = paper.replace(/_(\d+)$/, "_ms_$1");
  const last = pageCount(name);
  const list = M.w[paper] ?? [];
  const from = startOf(id);
  const i = list.findIndex(([x]) => x === Number(n));
  if (!last || i < 0 || !from || from > last) return undefined;
  if (list.some(([x], j) => j !== i && startOf(`${paper}#${x}`) === from)) return undefined;
  const to = i + 1 < list.length ? startOf(`${paper}#${list[i + 1][0]}`) : last;
  if (!to || (i + 1 < list.length && to <= from) || to > last) return undefined;
  return { name, from, to, ...((pageRatios(name)?.[from - 1] ?? 1.414) < 1 ? { wide: true } : {}) };
}

/** On the page of a written question's second topic: what it is mostly about. */
function aboutFor(id: string, code: string, num: string): string | undefined {
  const [main, second] = tagsOf(id);
  if (!main || second !== num || main === num) return undefined;
  const name = (n: string) => topicalFor(code).find((e) => e.sub.num === n)?.sub.name;
  const [a, b] = [name(main), name(num)];
  return a && b ? `Mostly about ${lowerName(a)}, with some ${lowerName(b)}.` : undefined;
}

/** `num` is the topic the page is for ("3.3"). */
export function forPage(questions: TopicalQuestion[], code: string, num: string, reasonsFile?: string): PageQuestion[] {
  const why = reasonsFile ? topicReasons(reasonsFile) : null;
  return questions.map((q) => {
    if (q.kind !== "mcq") {
      const scheme = schemeFor(q.id);
      const worked = WORKED.get(q.id);
      const about = aboutFor(q.id, code, num);
      const ms = startOf(q.id);
      return { ...q, ms, ...(scheme ? { scheme } : {}), ...(worked ? { worked } : {}), ...(about ? { about } : {}) };
    }
    const text = typedFor(q.id);
    return { ...q, ...(SAME[q.id] ? { same: SAME[q.id] } : {}), ...(text ? { text } : {}), ...(why?.has(q.id) ? { why: true } : {}) };
  });
}
