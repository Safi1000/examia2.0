import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { familyOfCode, paperFamily, type PaperSubject } from "@/lib/paper-builder";
import { syllabusByCode } from "@/lib/syllabus";
import { matchTopic, type TopicWords } from "@/lib/topic-match";
import { DEMO } from "@/lib/demo";
import TAGS from "@/lib/past-paper-tags.json";
import WORDS from "@/lib/topic-words.json";

/**
 * The syllabus topic of each question part, for a paper just attached to a
 * test: from the past paper tags when it is a Cambridge paper on file, else
 * from its wording (lib/topic-match.ts, which also says when it isn't sure).
 */
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

export async function POST(req: NextRequest) {
  // Demo mode (a local preview only) has no sign-in to check.
  if (!DEMO && !(await staffWith(req, "marking", "tests"))) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  const raw = await req.text().catch(() => "");
  if (raw.length > 200_000) return NextResponse.json({ error: "too long" }, { status: 413, headers });
  let b: { paper?: unknown; level?: unknown; subject?: unknown; questions?: unknown };
  try {
    b = JSON.parse(raw) ?? {};
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400, headers });
  }
  const paper = typeof b.paper === "string" && /^\d{4}_[msw]\d{2}_\d{2}$/.test(b.paper) ? b.paper : null;
  const subject = (["Accounting", "Economics", "Business"] as PaperSubject[]).find((s) => String(b.subject ?? "").toLowerCase().includes(s.toLowerCase().slice(0, 7)));
  const level = b.level === "AS" || b.level === "A2" || b.level === "O" ? b.level : null;
  const family = paper ? familyOfCode(paper.slice(0, 4)) : subject && level ? paperFamily(level === "O" ? "IGCSE and O Level" : level, subject) : null;
  const syllabus = family && syllabusByCode(family.syllabus);
  if (!family || !syllabus) return NextResponse.json({ topics: [], found: {} }, { headers });

  const topics = syllabus.topics.filter((t) => !family.asOnly || t.name.includes("(AS Level)"));
  const subs = (topics.length ? topics : syllabus.topics).flatMap((t) => t.subs.map((s) => ({ num: s.num, name: s.name })));
  const nameOf = (num: string) => subs.find((s) => s.num === num || num.startsWith(`${s.num}.`))?.name ?? "";
  const found: Record<string, { topic: string; sure: boolean }> = {};
  const questions = b.questions && typeof b.questions === "object" ? Object.entries(b.questions as Record<string, unknown>).slice(0, 80) : [];
  for (const [q, words] of questions) {
    const tag = paper ? (TAGS as Record<string, string[]>)[`${paper}#${q}`]?.[0] : undefined;
    if (tag && nameOf(tag)) {
      found[q] = { topic: nameOf(tag), sure: true };
      continue;
    }
    const m = typeof words === "string" ? matchTopic((WORDS as unknown as TopicWords)[family.syllabus], words.slice(0, 8000), subs.map((s) => s.num)) : null;
    if (m) found[q] = { topic: nameOf(m.num), sure: m.sure };
  }
  return NextResponse.json({ topics: subs.map((s) => s.name), found }, { headers });
}
