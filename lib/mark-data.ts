import type { Question } from "@/types";
import { marksOf, readPaperParts, type PaperChoice } from "@/lib/paper-parts";

/**
 * Marking by question part: the list of parts in a paper (read from the PDF
 * when it is attached, lib/paper-parts.ts), each paper's marks part by part,
 * and what the assistant hands over about a student. Kept in private storage
 * by /api/admin/mark-data; students never receive any of it.
 */
export type Part = { id: string; label: string; q: number; marks: number; /** Syllabus topic, "" when not known. */ topic: string; /** False: a guess someone should look at. */ sure: boolean };
export type PartList = { parts: Part[]; choices: PaperChoice[]; at: string };
export type PaperMarks = { /** Mark per part; a part not marked yet is missing. */ marks: Record<string, number>; why: Record<string, string>; /** Answer pages opened, by question. */ seen: Record<string, number[]>; at: string };
export type Stage = "fix" | "task" | "retry" | "done";
export type Hand = {
  /** By submission id, then question id. */
  papers: Record<string, Record<string, PaperMarks>>;
  /** The one topic being fixed now. */
  fix?: { topic: string; stage: Stage; task: string; /** Last retry, out of 10. */ retry?: number; sub?: string; at: string };
  /** One line for Hamza. */
  note?: { text: string; at: string };
  /** Something only Hamza can decide. */
  ask?: { text: string; at: string };
  /** Papers held for Hamza to look at before they go out. */
  sent: Record<string, string>;
};
export const emptyHand = (): Hand => ({ papers: {}, sent: {} });

export const WHY = ["Knowledge", "Application", "Analysis", "Evaluation", "Not attempted"];
/** Under this many marks a topic says nothing yet. */
export const ENOUGH = 10;
/** A retry out of 10 needs this to move on. */
export const PASS = 7;
/** This far outside the student's usual range, Hamza looks before it goes out. */
export const FAR = 10;

export type HandPatch = { paper?: { sub: string; q: string; data: PaperMarks }; fix?: Hand["fix"] | null; note?: string; ask?: string; sent?: { sub: string; on: boolean } };

/** One change to a student's file. The same rule on the server and in demo mode. */
export function applyPatch(h: Hand, p: HandPatch, now = new Date().toISOString()): Hand {
  const next: Hand = { ...h, papers: { ...h.papers }, sent: { ...h.sent } };
  if (p.paper) next.papers[p.paper.sub] = { ...next.papers[p.paper.sub], [p.paper.q]: { ...p.paper.data, at: now } };
  if (p.fix !== undefined) next.fix = p.fix ? { ...p.fix, at: now } : undefined;
  if (p.note !== undefined) next.note = p.note.trim() ? { text: p.note.trim(), at: now } : undefined;
  if (p.ask !== undefined) next.ask = p.ask.trim() ? { text: p.ask.trim(), at: now } : undefined;
  if (p.sent) {
    if (p.sent.on) next.sent[p.sent.sub] = now;
    else delete next.sent[p.sent.sub];
  }
  return next;
}

/** The name an uploaded file is filed under: its own id in the address, the same for every page of it. */
export function fileKey(url: string): string | null {
  const id = url.split(/[?#]/)[0].match(/\/upload\/.*\/([^/]+)\.\w+$/)?.[1];
  return id ? `f_${id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}` : null;
}
/** Where a question's part list may be: its attached files first, then the question itself. */
export function partKeys(q: Pick<Question, "id" | "attachments">): string[] {
  return [...new Set([...(q.attachments ?? []).map(fileKey).filter((k): k is string => !!k), `q_${q.id}`])];
}

/** Parts typed into the question itself ("(a) State ... [2]"), when they add up to its marks. */
function typedParts(q: Question): PartList | null {
  if (q.type === "mcq" || !/\[\s*\d{1,2}(?:\s*marks?)?\s*\]|\(\s*\d{1,2}\s*marks?\s*\)/i.test(q.prompt)) return null;
  const read = readPaperParts([q.prompt.split("\n").map((text, i) => ({ x: 0, y: i * 20, text }))]);
  if (read.parts.length < 2 || marksOf(read) !== q.marks) return null;
  return { parts: read.parts.map((p) => ({ ...p, label: p.label.replace(/^1(?=\()/, ""), topic: q.topic === "General" ? "" : q.topic, sure: q.topic !== "General" })), choices: read.choices, at: "" };
}

/** The part list of a question, or null when it has none that fits its marks. */
export function partsOf(q: Question, lists: Record<string, PartList | null>): PartList | null {
  for (const k of partKeys(q)) if (lists[k]?.parts.length) return lists[k];
  return typedParts(q);
}

/** Marks given so far. With "answer one of these", the best ones count. */
export function sheetTotal(list: PartList, marks: Record<string, number>): { got: number; done: boolean; left: Part[] } {
  const qs = [...new Set(list.parts.map((p) => p.q))];
  const of = (q: number) => list.parts.filter((p) => p.q === q);
  const got = (q: number) => of(q).reduce((n, p) => n + (marks[p.id] ?? 0), 0);
  const blank = (q: number) => of(q).filter((p) => marks[p.id] === undefined);
  const inChoice = new Set(list.choices.flatMap((c) => c.qs));
  let sum = qs.filter((q) => !inChoice.has(q)).reduce((n, q) => n + got(q), 0);
  const left = qs.filter((q) => !inChoice.has(q)).flatMap(blank);
  for (const c of list.choices) {
    sum += c.qs.map(got).sort((a, b) => b - a).slice(0, c.pick).reduce((a, b) => a + b, 0);
    // Only the questions the student chose need marks; a chosen one needs all of its parts.
    const started = c.qs.filter((q) => blank(q).length < of(q).length);
    left.push(...started.flatMap(blank));
    if (started.length < c.pick) left.push(...c.qs.filter((q) => !started.includes(q)).slice(0, c.pick - started.length).flatMap(blank));
  }
  return { got: sum, done: !left.length, left };
}

/**
 * What is still missing on one answer's sheet. `strict` (the assistant): every
 * page opened and a reason for every mark under half, as well as every mark.
 */
export function sheetState(list: PartList, data: PaperMarks | undefined, pages: number, q: string, strict = true) {
  const marks = data?.marks ?? {}, t = sheetTotal(list, marks), seen = new Set(data?.seen[q] ?? []);
  const needWhy = strict ? list.parts.filter((p) => marks[p.id] !== undefined && marks[p.id] < p.marks / 2 && !data?.why[p.id]) : [];
  const unopened = strict ? Array.from({ length: pages }, (_, i) => i).filter((n) => !seen.has(n)) : [];
  return { ...t, needWhy, unopened, ready: t.done && !needWhy.length && !unopened.length };
}

export type TopicMarks = { name: string; got: number; of: number };
/** Marks by topic from one question's sheet. Unsure topics and questions not chosen are left out. */
export function topicMarks(list: PartList, marks: Record<string, number>): TopicMarks[] {
  const m = new Map<string, TopicMarks>();
  for (const p of list.parts) {
    if (!p.topic || !p.sure || marks[p.id] === undefined) continue;
    const t = m.get(p.topic) ?? { name: p.topic, got: 0, of: 0 };
    m.set(p.topic, { name: p.topic, got: t.got + marks[p.id], of: t.of + p.marks });
  }
  return [...m.values()];
}
export function addTopics(lists: TopicMarks[][]): TopicMarks[] {
  const m = new Map<string, TopicMarks>();
  for (const t of lists.flat()) {
    const have = m.get(t.name) ?? { name: t.name, got: 0, of: 0 };
    m.set(t.name, { name: t.name, got: have.got + t.got, of: have.of + t.of });
  }
  return [...m.values()];
}
export const pct = (x: { got: number; of: number }) => Math.round((x.got / (x.of || 1)) * 100);

// ---- What the server accepts ----
const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,90}$/.test(v) && v !== "__proto__";
const isPart = (v: string) => /^\d{1,3}[a-h]?[ivx]{0,4}$/.test(v);

export function cleanList(v: unknown): PartList | null {
  const o = obj(v), seen = new Set<string>();
  if (!Array.isArray(o.parts) || o.parts.length > 120) return null;
  const parts: Part[] = [];
  for (const raw of o.parts) {
    const p = obj(raw), id = str(p.id, 10), marks = whole(p.marks, 100), q = whole(p.q, 200);
    if (!isPart(id) || seen.has(id) || !marks || q === null) return null;
    seen.add(id);
    parts.push({ id, label: str(p.label, 16) || id, q, marks, topic: str(p.topic, 120), sure: p.sure === true });
  }
  const choices = (Array.isArray(o.choices) ? o.choices : []).slice(0, 8).flatMap((raw) => {
    const c = obj(raw), pick = whole(c.pick, 10), qs = (Array.isArray(c.qs) ? c.qs : []).filter((n): n is number => whole(n, 200) !== null);
    return pick && qs.length > pick ? [{ pick, qs }] : [];
  });
  return { parts, choices, at: new Date().toISOString() };
}

export function cleanPatch(v: unknown): HandPatch | null {
  const o = obj(v), out: HandPatch = {};
  if (o.paper) {
    const p = obj(o.paper), d = obj(p.data);
    if (!isId(p.sub) || !isId(p.q)) return null;
    const marks: Record<string, number> = {}, why: Record<string, string> = {};
    for (const [k, n] of Object.entries(obj(d.marks)).slice(0, 120)) if (isPart(k) && whole(n, 100) !== null) marks[k] = n as number;
    for (const [k, w] of Object.entries(obj(d.why)).slice(0, 120)) if (isPart(k) && WHY.includes(w as string)) why[k] = w as string;
    const seen: Record<string, number[]> = {};
    for (const [k, n] of Object.entries(obj(d.seen)).slice(0, 40)) if (isId(k) && Array.isArray(n)) seen[k] = n.filter((x): x is number => whole(x, 500) !== null).slice(0, 200);
    out.paper = { sub: p.sub, q: p.q, data: { marks, why, seen, at: "" } };
  }
  if (o.fix === null) out.fix = null;
  else if (o.fix) {
    const f = obj(o.fix), stage = f.stage as Stage, topic = str(f.topic, 120), retry = whole(f.retry, 10);
    if (!topic || !["fix", "task", "retry", "done"].includes(stage)) return null;
    out.fix = { topic, stage, task: str(f.task, 160), ...(retry === null ? {} : { retry }), ...(isId(f.sub) ? { sub: f.sub } : {}), at: "" };
  }
  if (typeof o.note === "string") out.note = str(o.note, 160);
  if (typeof o.ask === "string") out.ask = str(o.ask, 200);
  if (o.sent) {
    const s = obj(o.sent);
    if (!isId(s.sub)) return null;
    out.sent = { sub: s.sub, on: s.on === true };
  }
  return Object.keys(out).length ? out : null;
}
