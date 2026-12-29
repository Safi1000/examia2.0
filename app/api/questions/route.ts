import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { tagsOf, topicalFor, type Seg, type QuestionText } from "@/lib/topical";
import { typedFor } from "@/lib/topic-typed";
import reasonIndex from "@/public/mcq-reasons/index.json";

/**
 * Past paper questions by id, for a student's own list of questions to try
 * again (components/past-papers/MistakesRun.tsx). The phone keeps only the ids.
 *
 *   /api/questions?ids=0452_s25_12%233,0452_w24_13%2311
 *
 * Ten at most, sorted by the page so the same ten are one stored answer. An id
 * that is not a sorted question any more is left out, and the page drops it.
 */
export interface QuestionById {
  id: string;
  kind: "mcq" | "written";
  c: string;
  n: number;
  s: string;
  y: number;
  href: string;
  segs: Seg[];
  a?: string;
  text?: QuestionText;
  /** Its main topic: the name, the page, and the file with the reasons for its answers. */
  topic: string;
  topicHref: string;
  reasons?: string;
}

const MAX = 10;
const ID = /^(\d{4})_[msw]\d\d_\d{1,2}#\d{1,2}$/;

function find(id: string): QuestionById | null {
  const s = PAST_PAPER_SYLLABI.find((x) => x.code === ID.exec(id)?.[1]);
  const main = tagsOf(id)[0];
  const e = s && main ? topicalFor(s.code).find((x) => x.sub.num === main) : undefined;
  const q = e?.questions.find((x) => x.id === id);
  if (!s || !e || !q) return null;
  const topicHref = `/past-papers/${s.slug}/topics/${e.slug}`;
  const base = { id, kind: q.kind, c: q.c, n: q.n, s: q.s, y: q.y, href: q.href, topic: e.sub.name, topicHref };
  if (q.kind === "written") return { ...base, segs: [] };
  const reasons = (reasonIndex as Record<string, Array<{ file: string; all: string }>>)[s.code]?.find((t) => t.all === topicHref)?.file;
  return { ...base, segs: q.segs, a: q.a, text: typedFor(id), reasons };
}

export function GET(req: Request) {
  const ids = [...new Set((new URL(req.url).searchParams.get("ids") ?? "").split(","))];
  if (ids.length > MAX || !ids.every((id) => ID.test(id))) return Response.json({ questions: [] }, { status: 400 });
  return Response.json(
    { questions: ids.map(find).filter((q) => q !== null) },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
}
