import { topicalFor } from "@/lib/topical";
import { syllabusByPaperCode } from "@/lib/past-papers";
import { CHECKS, CHECK_PER_TOPIC, CHECK_TOPICS, type CheckQuestion } from "@/lib/marks-check";

/**
 * "Where am I losing marks?": ten real past paper multiple choice questions,
 * picked on the server so the browser never gets the whole question bank.
 *
 *   /api/marks-check?k=0455&s=417
 *
 * `k` is the subject and level (lib/marks-check.ts), `s` a seed from 0 to 999
 * the page picks at random, so each go is a fresh set and repeat seeds are
 * served from the cache. Five subtopics from across the syllabus (one per main
 * topic where it can), two questions on each, so the result can say which
 * topics cost the most. Only the small JSON goes out: the question pictures
 * load from the paper image store, as on the topical pages.
 */
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function GET(req: Request) {
  const url = new URL(req.url);
  const check = CHECKS.find((c) => c.key === url.searchParams.get("k"));
  const seed = Number(url.searchParams.get("s"));
  const syl = check ? syllabusByPaperCode(check.code) : null;
  if (!check || !syl || !Number.isInteger(seed) || seed < 0 || seed > 999) return Response.json({ questions: [] }, { status: 400 });

  const rand = rng(seed + 1);
  // Subtopics with at least two multiple choice questions on the chosen papers.
  // Questions from the last ten years first: closest to how Cambridge asks now.
  const newest = Math.max(...topicalFor(check.code).flatMap((e) => e.questions.map((q) => q.y)));
  const subs = topicalFor(check.code)
    .filter((e) => !check.asOnly || e.topic.name.includes("(AS Level)"))
    .map((e) => {
      const all = e.questions.filter((q) => q.kind === "mcq" && q.a && check.papers.includes(q.num));
      const recent = all.filter((q) => q.y >= newest - 9);
      return { e, qs: recent.length >= CHECK_PER_TOPIC ? recent : all };
    })
    .filter((x) => x.qs.length >= CHECK_PER_TOPIC);

  // Spread across the syllabus: take turns between the main topics, in a random order.
  const byTopic = new Map<string, typeof subs>();
  for (const x of subs) byTopic.set(x.e.topic.num, [...(byTopic.get(x.e.topic.num) ?? []), x]);
  const topics = shuffle([...byTopic.values()].map((list) => shuffle(list, rand)), rand);
  const picked: typeof subs = [];
  for (let round = 0; picked.length < CHECK_TOPICS && topics.some((t) => t.length > round); round++)
    for (const t of topics) if (t[round] && picked.length < CHECK_TOPICS) picked.push(t[round]);

  const make = (x: (typeof subs)[number], q: (typeof subs)[number]["qs"][number]): CheckQuestion => ({
    id: q.id,
    c: q.c,
    n: q.n,
    segs: q.segs,
    a: q.a!,
    sub: x.e.sub.num,
    name: x.e.sub.name,
    href: `/past-papers/${syl.slug}/topics/${x.e.slug}`,
  });
  // Two on each subtopic, asked in two rounds so the same topic never comes twice in a row.
  const rounds: CheckQuestion[][] = [];
  for (const x of picked) {
    const qs = shuffle(x.qs, rand).slice(0, CHECK_PER_TOPIC);
    qs.forEach((q, r) => (rounds[r] ??= []).push(make(x, q)));
  }
  const [first = [], second = []] = rounds.map((r) => shuffle(r, rand));
  if (second.length > 1 && second[0].sub === first.at(-1)?.sub) second.push(second.shift()!);
  const questions = [...first, ...second];

  return Response.json(
    { questions },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
}
