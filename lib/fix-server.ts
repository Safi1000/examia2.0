import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Answer, Question, Submission, Test } from "@/types";
import { serviceClient } from "@/lib/push-server";
import * as store from "@/lib/teacher-files";
import { DEMO } from "@/lib/demo";
import { createSeed } from "@/lib/data/seed";
import { paperTopics } from "@/lib/class-brief";
import { partKeys, type Hand, type PartList } from "@/lib/mark-data";
import { mcqUsable, paperFamily, type McqDataLike, type PaperSubject } from "@/lib/paper-builder";
import { levelOf } from "@/lib/timetable";
import { matchTopic, type TopicWords } from "@/lib/topic-match";
import { topicalFor, type Seg, type TopicEntry } from "@/lib/topical";
import { SET, fixState, worst, type Fix, type FixFile, type Go } from "@/lib/fix-loop";
import WORDS from "@/lib/topic-words.json";
import PARTS from "@/lib/fix-parts.json";
import MCQ from "@/lib/past-paper-mcq.json";

/**
 * The fix loop on the server: works out the topic from a released paper, picks
 * the questions, marks the multiple choice and keeps where each student is, one
 * small private file per student (fix/<student id>.json in the "teacher"
 * bucket). Never kept with the assistant's marks, so neither can overwrite the
 * other.
 */
type Sb = ReturnType<typeof serviceClient>;
type Part = { id: string; p: string; m: number; t: string; c?: string };
const WRITTEN = PARTS as unknown as Record<string, Record<string, Part[]>>;
/** What the test builder knows of a multiple choice question: left out when it can't stand alone, typed out when it reads as text. */
const mcqEntry = (id: string) => {
  const [paper, n] = id.split("#");
  return (MCQ as unknown as McqDataLike).q[paper]?.[Number(n) - 1];
};
/** Syllabus names too long for a phone, said shortly. */
const SHORT: Record<string, string> = {
  "9708 2.2": "Elasticity of demand", "9708 3.2": "Methods of government intervention", "9708 6.5": "Policies for the current account", "9708 7.4": "Externalities",
  "9708 7.5": "Costs, revenue and profit", "9708 8.1": "Policies to correct market failure", "9708 8.2": "Redistribution of income and wealth", "9708 8.3": "Labour markets",
  "9708 10.2": "Links between macroeconomic problems", "9708 10.3": "Meeting macroeconomic objectives", "9708 11.1": "Policies for the balance of payments",
  "9708 11.4": "Levels of development", "9708 11.5": "How countries at different levels are linked", "0455 5.4": "Economic development", "9706 1.6": "Analysis of accounts",
  "9706 3.5": "Analysis of accounts", "0452 4.2": "Depreciation and disposals", "0452 4.4": "Irrecoverable debts", "0452 6.1": "Accounting ratios",
  "0450 1.5": "Business and stakeholder objectives", "0450 4.4": "Costs, scale and break even", "0452 2.1": "Double entry",
};

// ---- Where the files live. The local demo keeps them in the computer's own temporary folder. ----
const demoDir = join(tmpdir(), "ht-demo-fix");
export async function readFixes(sb: Sb | null, student: string): Promise<FixFile> {
  if (!sb) return JSON.parse(await readFile(join(demoDir, `${student}.json`), "utf8").catch(() => '{"fixes":[]}')) as FixFile;
  return (await store.read<FixFile>(sb, `fix/${student}.json`)) ?? { fixes: [] };
}
async function writeFixes(sb: Sb | null, student: string, file: FixFile) {
  if (sb) {
    await store.ensureBucket(sb);
    return store.write(sb, `fix/${student}.json`, file);
  }
  const path = join(demoDir, `${student}.json`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(file));
}
/** One change to a student's file, after any other still being saved. */
const change = <T>(sb: Sb | null, student: string, job: (file: FixFile) => T | Promise<T>): Promise<T> =>
  store.serial(`fix/${student}`, async () => {
    const file = await readFixes(sb, student), before = JSON.stringify(file);
    const out = await job(file);
    if (JSON.stringify(file) !== before) await writeFixes(sb, student, file);
    return out;
  });
export async function allFixes(sb: Sb | null): Promise<Record<string, Fix[]>> {
  if (sb) {
    await store.ensureBucket(sb);
    const all = await store.many<FixFile>(sb, "fix", await store.names(sb, "fix"));
    return Object.fromEntries(Object.entries(all).map(([id, f]) => [id, f?.fixes ?? []]));
  }
  const ids = (await readdir(demoDir).catch(() => [] as string[])).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));
  return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, (await readFixes(null, id)).fixes] as const)));
}

// ---- The paper ----
type Paper = { test: Test; sub: Submission; hand: Hand | null; lists: Record<string, PartList | null>; level: "O" | "AS" | "A2" | null };

/** A released paper with its marks, or null when there is nothing released. */
async function paperOf(sb: Sb | null, student: string, testId: string): Promise<Paper | null> {
  if (!sb) {
    const db = createSeed(), test = db.tests.find((t) => t.id === testId), sub = db.submissions.find((s) => s.testId === testId && s.studentId === student && s.status === "released");
    const cls = db.classes.find((c) => c.id === (test?.classId ?? db.students.find((s) => s.id === student)?.classIds[0]));
    return test && sub ? { test, sub: whole(test, sub), hand: null, lists: {}, level: cls ? levelOf(cls) : null } : null;
  }
  const [t, qs, s] = await Promise.all([
    sb.from("tests").select("id,title,subject,class_id").eq("id", testId).maybeSingle(),
    sb.from("questions").select("id,type,prompt,marks,topic,attachment_urls,sort_order").eq("test_id", testId).order("sort_order"),
    sb.from("submissions").select("id,status,answers(question_id,type,marks_awarded,text,photo_url,photo_urls)").eq("test_id", testId).eq("student_id", student).eq("status", "released").limit(1).maybeSingle(),
  ]);
  const bad = t.error ?? qs.error ?? s.error;
  if (bad) throw new Error(bad.message);
  if (!t.data || !s.data || !qs.data?.length) return null;
  const [classes, mine] = await Promise.all([
    sb.from("classes").select("id,name"),
    sb.from("student_classes").select("class_id").eq("student_id", student),
  ]);
  if (classes.error || mine.error) throw new Error("Couldn't read the class.");
  const levelIds = t.data.class_id ? [t.data.class_id] : (mine.data ?? []).map((r) => r.class_id);
  const levels = [...new Set((classes.data ?? []).filter((c) => levelIds.includes(c.id)).map((c) => levelOf({ name: c.name as string })))];
  const questions = qs.data.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt ?? "", marks: q.marks, topic: q.topic ?? "", attachments: ((q.attachment_urls as string[]) ?? []).filter(Boolean), order: q.sort_order ?? 0, ...(q.type === "mcq" ? { options: [], correctIndex: -1 } : {}) }) as unknown as Question);
  const test = { id: t.data.id, title: t.data.title, subject: t.data.subject ?? "", questions } as Test;
  const answers = ((s.data.answers ?? []) as Array<Record<string, unknown>>).map((a) => ({ questionId: a.question_id, type: a.type, marksAwarded: a.marks_awarded ?? 0 }) as Answer);
  // Something handed in still waits for its mark: what was lost isn't known yet.
  if (((s.data.answers ?? []) as Array<Record<string, unknown>>).some((a) => a.type !== "mcq" && a.marks_awarded === null && (a.text || a.photo_url || (a.photo_urls as string[] | null)?.length))) return null;
  const keys = [...new Set(questions.filter((q) => q.type !== "mcq").flatMap(partKeys))];
  await store.ensureBucket(sb);
  const [hand, lists] = await Promise.all([store.read<Hand>(sb, `hand/${student}.json`), store.many<PartList>(sb, "parts", keys)]);
  return { test, sub: whole(test, { id: s.data.id, testId, studentId: student, status: "released", answers } as unknown as Submission), hand, lists, level: levels.length === 1 ? levels[0] : null };
}
/** On a released paper, a question left blank scored nothing. */
const whole = (test: Test, sub: Submission): Submission => ({
  ...sub,
  answers: [...sub.answers, ...test.questions.filter((q) => !sub.answers.some((a) => a.questionId === q.id)).map((q) => ({ questionId: q.id, type: q.type, marksAwarded: 0 }) as Answer)],
});

// ---- The topic ----
const plain = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
/** The syllabus topic a label names: its own name, else a match the wording is sure of. A list of topics is not one topic. */
export function topicNamed(entries: TopicEntry[], syllabus: string, label: string): TopicEntry | null {
  const exact = entries.find((e) => plain(e.sub.name) === plain(label));
  if (exact) return exact;
  // "Depreciation and disposal of assets": every piece has to point at the same topic.
  const found = label.split(/[,;/+&]|\band\b/i).map((x) => x.trim()).filter(Boolean).map((x) => matchTopic((WORDS as unknown as TopicWords)[syllabus], x, entries.map((e) => e.sub.num)));
  return found.length && found.every((m) => m?.sure && m.num === found[0]!.num) ? (entries.find((e) => e.sub.num === found[0]!.num) ?? null) : null;
}
/** The weakest topic of a paper, from the marks for each part, or null when it can't be named for certain. */
export function weakTopic(p: Paper): { code: string; entry: TopicEntry; lost: number; of: number } | null {
  const subject = (["Accounting", "Economics", "Business"] as PaperSubject[]).find((s) => p.test.subject.toLowerCase().includes(s.toLowerCase().slice(0, 7)));
  if (!subject || !p.level) return null;
  const family = paperFamily(p.level === "O" ? "IGCSE and O Level" : p.level, subject), code = family.codes[0];
  const all = topicalFor(code), half = all.filter((e) => e.topic.name.includes("(AS Level)")), entries = family.asOnly && half.length ? half : all;
  const by = new Map<string, { entry: TopicEntry; got: number; of: number }>();
  let named = 0;
  const add = (label: string, got: number, of: number) => {
    const entry = topicNamed(entries, family.syllabus, label);
    if (!entry) return;
    named += of;
    const t = by.get(entry.sub.num) ?? { entry, got: 0, of: 0 };
    by.set(entry.sub.num, { entry, got: t.got + got, of: t.of + of });
  };
  for (const t of paperTopics(p.test, p.sub, p.hand, p.lists)) add(t.name, t.got, t.of);
  // No topic on any question, but the test itself is on one ("Elasticity"): then the whole paper is that topic.
  if (!named) {
    const of = p.test.questions.reduce((n, q) => n + q.marks, 0), got = p.sub.answers.reduce((n, a) => n + (a.marksAwarded ?? 0), 0);
    const title = p.test.title.replace(/\b(as|a2|igcse|o|a) level\b|\bigcse\b|\b(class )?test\b|#?\d+|accounting|economics|business( studies)?/gi, " ").trim();
    if (title) add(title, got, of);
  }
  const w = worst([...by.values()]);
  return w ? { code, entry: w.entry, lost: w.of - w.got, of: w.of } : null;
}

// ---- The questions ----
/** The same order every time for one student and topic, different between students. */
function shuffled<T extends { id: string }>(list: T[], seed: string): T[] {
  const key = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    return h;
  };
  return [...list].sort((a, b) => key(seed + a.id) - key(seed + b.id) || a.id.localeCompare(b.id));
}
const partId = (x: Part) => `${x.id}${x.p.replace(/^\d+/, "")}`;

/** Everything usable on a topic, in this student's order: the last ten years first, one from each paper before a second. */
function pool(code: string, num: string, seed: string): { kind: Fix["kind"]; ids: string[] } | null {
  const mcq = (topicalFor(code).find((e) => e.sub.num === num)?.questions ?? []).filter((q) => q.kind === "mcq" && q.a && q.segs.length === 1 && mcqUsable(mcqEntry(q.id)));
  if (mcq.length >= SET * 2) {
    const newest = Math.max(...mcq.map((q) => q.y)), papers = new Map<string, number>();
    const ranked = shuffled(mcq, seed).map((q) => {
      const nth = papers.get(q.c) ?? 0;
      papers.set(q.c, nth + 1);
      return { id: q.id, rank: nth * 2 + (q.y >= newest - 9 ? 0 : 1) };
    });
    return { kind: "mcq", ids: ranked.sort((a, b) => a.rank - b.rank).map((x) => x.id) };
  }
  const parts = WRITTEN[code]?.[num] ?? [];
  return parts.length > 1 ? { kind: "written", ids: shuffled(parts.map((x) => ({ id: partId(x) })), seed).map((x) => x.id) } : null;
}
const size = (kind: Fix["kind"]) => (kind === "mcq" ? SET : 1);
const used = (file: FixFile) => new Set(file.fixes.flatMap((f) => f.goes.flatMap((g) => g.ids)));

/** The next go: new questions, topped up with ones missed before when the new ones run out. */
function nextIds(file: FixFile, f: Fix, student: string): string[] {
  const have = used(file), n = size(f.kind), fresh = (pool(f.code, f.num, student + f.num)?.ids ?? []).filter((id) => !have.has(id)).slice(0, n);
  if (f.kind === "written" || fresh.length === n) return fresh;
  const missed = f.goes.flatMap((g) => g.ids.filter((id, i) => g.picks?.[i] !== answerOf(f.code, id)));
  return [...fresh, ...missed].slice(0, n);
}
const questionOf = (code: string, id: string) => topicalFor(code).flatMap((e) => e.questions).find((q) => q.id === id);
const answerOf = (code: string, id: string) => questionOf(code, id)?.a;

/** A question as a screen shows it. */
export type FixQuestion = { id: string; /** "0455/22/M/J/25" */ c: string; n: number; seg?: Seg; a?: string; /** Multiple choice that reads as text. */ stem?: string; options?: string[]; /** Written: the business, the words, the marks, "1(b)". */ story?: string; text?: string; marks?: number; label?: string; ms?: string };
export function questionsFor(f: Pick<Fix, "code" | "num" | "kind">, ids: string[]): FixQuestion[] {
  return ids.flatMap((id): FixQuestion[] => {
    if (f.kind === "mcq") {
      const q = questionOf(f.code, id);
      const e = mcqEntry(id), typed = mcqUsable(e) && e[5] === 1 && e[7] && e[8]?.length === 4;
      return q ? [{ id, c: q.c, n: q.n, seg: q.segs[0], a: q.a, ...(typed ? { stem: e[7], options: e[8] } : {}) }] : [];
    }
    const x = WRITTEN[f.code]?.[f.num]?.find((w) => partId(w) === id), q = x && questionOf(f.code, x.id);
    if (!x) return [];
    const [paper] = x.id.split("#");
    return [{ id, c: q?.c ?? "", n: q?.n ?? 0, story: x.c, text: x.t, marks: x.m, label: x.p, ms: `/papers/pdf/${paper.replace(/_(\d+)$/, "_ms_$1")}.pdf${q?.ms ? `#page=${q.ms}` : ""}` }];
  });
}

// ---- What a student can do ----
const isFor = (test: string) => (f: Fix) => f.test === test || !!f.also?.includes(test);
/** The fix that belongs to one released result, made the first time the result is opened. Null: nothing to fix, or it can't be said for certain. */
export async function fixForResult(sb: Sb | null, student: string, testId: string, now = Date.now()): Promise<Fix | null> {
  const have = (await readFixes(sb, student)).fixes.find(isFor(testId));
  if (have) return have;
  const paper = await paperOf(sb, student, testId);
  const weak = paper && weakTopic(paper);
  if (!paper || !weak) return null;
  const { code, entry } = weak, num = entry.sub.num;
  return change(sb, student, (file) => {
    const again = file.fixes.find(isFor(testId));
    if (again) return again;
    // Still working on this very topic: carry on with it, from this newer result.
    const going = file.fixes.find((f) => f.code === code && f.num === num && !["done", "help"].includes(fixState(f, now)));
    const at = new Date(now).toISOString();
    if (going) return Object.assign(going, { also: [...(going.also ?? []), going.test], test: testId, lost: weak.lost, of: weak.of, at });
    const set = pool(code, num, student + num), have = used(file), fresh = set?.ids.filter((id) => !have.has(id)) ?? [];
    if (!set || fresh.length < size(set.kind) * 2) return null;
    const f: Fix = { test: testId, subject: paper.test.subject, code, num, topic: SHORT[`${code} ${num}`] ?? entry.sub.name, full: entry.sub.name, lost: weak.lost, of: weak.of, kind: set.kind, goes: [], next: fresh.slice(0, size(set.kind)), at };
    file.fixes.unshift(f);
    return f;
  });
}

/** One finished go. Sending the same go twice changes nothing. */
export function saveGo(sb: Sb | null, student: string, test: string, go: number, sent: { picks?: string[]; photos?: string[] }, now = Date.now()): Promise<Fix | null> {
  return change(sb, student, (file) => {
    const f = file.fixes.find((x) => x.test === test);
    if (!f || go < f.goes.length) return f ?? null;
    if (go !== f.goes.length || !["start", "again"].includes(fixState(f, now))) return null;
    const made: Go = { ids: f.next, at: new Date(now).toISOString() };
    if (f.kind === "mcq") {
      if (sent.picks?.length !== f.next.length) return null;
      made.picks = sent.picks;
      made.right = f.next.filter((id, i) => sent.picks![i] === answerOf(f.code, id)).length;
    } else {
      if (!sent.photos?.length) return null;
      made.photos = sent.photos;
    }
    f.goes.push(made);
    f.next = nextIds(file, f, student);
    return f;
  });
}

// ---- What the assistant can do ----
/** Got it, or not yet, on a written answer. */
export function checkGo(sb: Sb | null, student: string, test: string, go: number, ok: boolean, now = Date.now()): Promise<Fix | null> {
  return change(sb, student, (file) => {
    const f = file.fixes.find((x) => x.test === test), g = f?.goes[go];
    if (!f || !g || f.kind !== "written") return null;
    // Checked already: a second tap doesn't push the next go further away.
    if (g.ok === undefined) Object.assign(g, { ok, checkedAt: new Date(now).toISOString() });
    return f;
  });
}
/** Sorted out in class. */
export function closeFix(sb: Sb | null, student: string, test: string, now = Date.now()): Promise<Fix | null> {
  return change(sb, student, (file) => {
    const f = file.fixes.find((x) => x.test === test);
    if (f) f.closed ??= new Date(now).toISOString();
    return f ?? null;
  });
}
export const db = () => (DEMO ? null : serviceClient());
export const ready = () => DEMO || store.storageReady();
