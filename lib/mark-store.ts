"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import type { Question } from "@/types";
import { loadPdfJs } from "@/lib/notes-client";
import { linesFrom, marksOf, readPaperParts, type ReadPaper } from "@/lib/paper-parts";
import { applyPatch, emptyHand, partKeys, type Hand, type HandPatch, type PaperMarks, type Part, type PartList } from "@/lib/mark-data";

/** Browser side of marking by question part: one shared copy, read once, saved as it changes. */
type State = { parts: Record<string, PartList | null>; hands: Record<string, Hand | null>; failed: boolean };
let state: State = { parts: {}, hands: {}, failed: false };
const listeners = new Set<() => void>();
const set = (n: Partial<State>) => {
  state = { ...state, ...n };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const DEMO_KEY = "ht_mark_data";
const demoRead = (): Pick<State, "parts" | "hands"> => {
  try {
    return { parts: {}, hands: {}, ...JSON.parse(localStorage.getItem(DEMO_KEY) ?? "{}") };
  } catch {
    return { parts: {}, hands: {} };
  }
};
// Only what this page has read is in memory: the rest stays as it was.
const demoWrite = () => {
  const d = demoRead();
  localStorage.setItem(DEMO_KEY, JSON.stringify({ parts: { ...d.parts, ...state.parts }, hands: { ...d.hands, ...state.hands } }));
};

async function call<T>(path: string, method: string, body: unknown): Promise<T> {
  const auth: Record<string, string> = {};
  if (!DEMO) {
    let { data } = await supabase().auth.getSession();
    if (!data.session) ({ data } = await supabase().auth.refreshSession());
    if (!data.session) throw new Error("You've been signed out. Sign in again.");
    auth.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(path, { method, headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify(body), keepalive: method === "PUT" });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error || "Couldn't reach the server. Try again.");
  return out;
}

const asking = new Set<string>();
/** Reads what isn't here yet (or everything named, with `again`). */
export async function loadMarks(keys: string[], students: string[], again = false) {
  const k = keys.filter((x) => (again || !(x in state.parts)) && !asking.has(x));
  const s = students.filter((x) => (again || !(x in state.hands)) && !asking.has(x) && !busy(x));
  if (!k.length && !s.length) return;
  if (DEMO) {
    const d = demoRead();
    const pick = <T,>(ids: string[], from: Record<string, T | null>) => Object.fromEntries(ids.map((id) => [id, from[id] ?? null]));
    return set({ parts: { ...state.parts, ...pick(k, d.parts) }, hands: { ...state.hands, ...pick(s, d.hands) } });
  }
  [...k, ...s].forEach((x) => asking.add(x));
  try {
    const r = await call<{ parts: State["parts"]; hands: State["hands"]; ready: boolean }>("/api/admin/mark-data", "POST", { keys: k, students: s });
    // A change made here while the read was on its way is newer.
    const hands = Object.fromEntries(Object.entries(r.hands).filter(([id]) => !busy(id)));
    set({ parts: { ...state.parts, ...r.parts }, hands: { ...state.hands, ...hands }, failed: !r.ready });
  } catch {
    set({ failed: true });
  } finally {
    [...k, ...s].forEach((x) => asking.delete(x));
  }
}

/** The part lists and student files a screen needs. */
export function useMarks(keys: string[], students: string[]) {
  const now = useSyncExternalStore(subscribe, () => state, () => state);
  const k = keys.join(","), s = students.join(",");
  useEffect(() => {
    void loadMarks(k ? k.split(",") : [], s ? s.split(",") : []);
    // Another person may have marked meanwhile: read again when the tab comes back.
    const back = () => document.visibilityState === "visible" && void loadMarks(k ? k.split(",") : [], s ? s.split(",") : [], true);
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [k, s]);
  const ready = useMemo(() => [...(k ? k.split(",") : [])].every((x) => x in now.parts) && [...(s ? s.split(",") : [])].every((x) => x in now.hands), [k, s, now]);
  return { parts: now.parts, hands: now.hands, ready, failed: now.failed };
}

// Changes wait here until the server has them, one at a time for each student.
const waiting = new Map<string, HandPatch[]>();
const running = new Set<string>();
const busy = (id: string) => running.has(id) || !!waiting.get(id)?.length;
export const marksWaiting = () => [...waiting.values()].some((v) => v.length > 0);

/** Saves one change: on screen at once, then to the server, tried again until it lands. */
export function patchHand(studentId: string, patch: HandPatch) {
  set({ hands: { ...state.hands, [studentId]: applyPatch(state.hands[studentId] ?? emptyHand(), patch) } });
  if (DEMO) return demoWrite();
  const list = waiting.get(studentId) ?? [];
  // Marks for the same answer still waiting: only the newest matters.
  const same = patch.paper && Object.keys(patch).length === 1 ? list.findIndex((p, i) => (i > 0 || !running.has(studentId)) && p.paper?.sub === patch.paper!.sub && p.paper.q === patch.paper!.q && Object.keys(p).length === 1) : -1;
  if (same >= 0) list[same] = patch;
  else list.push(patch);
  waiting.set(studentId, list);
  void run(studentId);
}
async function run(id: string) {
  if (running.has(id)) return;
  running.add(id);
  let wait = 600;
  while (waiting.get(id)?.length) {
    // A short pause gathers quick typing into one save.
    await new Promise((r) => setTimeout(r, wait));
    const list = waiting.get(id)!;
    try {
      await call("/api/admin/mark-data", "PUT", { studentId: id, patch: list[0] });
      list.shift();
      wait = 600;
      if (state.failed) set({ failed: false });
    } catch {
      set({ failed: true });
      wait = Math.min(wait * 2, 20_000);
    }
  }
  running.delete(id);
}
if (typeof window !== "undefined") window.addEventListener("beforeunload", (e) => marksWaiting() && e.preventDefault());

export async function saveParts(key: string, list: Pick<PartList, "parts" | "choices">) {
  const next: PartList = { parts: list.parts, choices: list.choices, at: new Date().toISOString() };
  if (!DEMO) await call("/api/admin/mark-data", "PUT", { key, list: next });
  set({ parts: { ...state.parts, [key]: next } });
  if (DEMO) demoWrite();
}

/** This student's marks for one answer, as they are at this moment (two quick taps never undo each other). */
export function paperNow(studentId: string, sub: string, q: string): PaperMarks {
  return state.hands[studentId]?.papers[sub]?.[q] ?? { marks: {}, why: {}, seen: {}, at: "" };
}

export type PaperRead = { parts: Part[]; choices: PartList["choices"]; problems: string[]; topics: string[]; /** What the front page says it is. */ about?: { subject?: string | null; level?: string | null; minutes?: number } };
type TopicHint = { level?: string | null; subject?: string | null };

/** Topics for these questions, and every topic of that syllabus to choose from. */
export async function findTopics(questions: Record<string, string>, paper: string | null, hint: TopicHint) {
  return call<{ topics: string[]; found: Record<string, { topic: string; sure: boolean }> }>("/api/admin/paper-topics", "POST", { paper, level: hint.level, subject: hint.subject, questions }).catch(() => ({ topics: [] as string[], found: {} as Record<string, { topic: string; sure: boolean }> }));
}

/** "AS Level Economics (9708)" on the front: the paper's own word on what it is comes before the test's settings. */
function namedOn(front: string): TopicHint {
  const m = front.replace(/\s+/g, " ").match(/\b(AS|A2|IGCSE|O|A)(?: Level)? (Accounting|Economics|Business)\b/);
  return m ? { level: m[1] === "AS" ? "AS" : m[1] === "A2" || m[1] === "A" ? "A2" : "O", subject: m[2] } : {};
}

/** "1 hour 15 minutes" or "40 minutes" on the front. */
function minutesOn(front: string): number | undefined {
  const h = front.match(/\b(\d)\s*hours?\b/i), m = front.match(/\b(\d{1,3})\s*min(?:ute)?s?\b/i);
  const n = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  return n >= 5 && n <= 240 ? n : undefined;
}

/** Reads a PDF's question parts, marks and topics, here in the browser. */
export async function readPaperFile(file: File, hint: TopicHint): Promise<PaperRead> {
  const lib = await loadPdfJs();
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  let read: ReadPaper, front = "";
  try {
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const items = (await (await doc.getPage(n)).getTextContent()).items.filter((i) => i.str);
      // PDFs count up from the bottom of the page; the reader counts down from the top.
      pages.push(linesFrom(items.map((i) => ({ str: i.str, x: i.transform[4], y: -i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || 10 }))));
    }
    front = pages[0]?.map((l) => l.text).join(" ") ?? "";
    read = readPaperParts(pages);
  } finally {
    void doc.destroy?.().catch(() => {});
  }
  const questions: Record<string, string> = {};
  for (const [id, w] of Object.entries(read.words)) {
    const q = id.match(/^\d+/)?.[0];
    if (q) questions[q] = `${questions[q] ?? ""} ${w}`.trim();
  }
  for (const p of read.parts) questions[p.q] ??= "";
  const { topics, found } = read.parts.length ? await findTopics(questions, read.paper, { ...hint, ...namedOn(front) }) : { topics: [], found: {} as Record<string, { topic: string; sure: boolean }> };
  return { parts: read.parts.map((p) => ({ ...p, topic: found[p.q]?.topic ?? "", sure: found[p.q]?.sure ?? false })), choices: read.choices, problems: read.problems, topics, about: { ...namedOn(front), minutes: minutesOn(front) } };
}

/** A stored PDF's page picture (".../upload/pg_1/..."): the whole PDF is behind it. */
const pdfPage = (q: Question) => q.attachments?.find((u) => /\/upload\/(?:[^/]+\/)*pg_\d+\//.test(u));
const readOnce = new Map<string, Promise<PaperRead | null>>();

/**
 * A paper uploaded as one PDF, with no question list yet: read from the stored
 * file itself, so nobody picks it again. Saved for every student's paper when
 * it adds up; otherwise handed back to be corrected. Null when it can't be read.
 */
export function readStoredPaper(q: Question, hint: TopicHint): Promise<PaperRead | null> {
  const url = pdfPage(q), key = partKeys(q)[0];
  if (!url) return Promise.resolve(null);
  const going = readOnce.get(key);
  if (going) return going;
  const job = (async () => {
    const auth: Record<string, string> = {};
    if (!DEMO) {
      const { data } = await supabase().auth.getSession();
      auth.Authorization = `Bearer ${data.session?.access_token ?? ""}`;
    }
    const res = await fetch(`/api/admin/test-pdf?u=${encodeURIComponent(url)}`, { headers: auth, cache: "no-store" });
    if (!res.ok) throw new Error("no file");
    const read = await readPaperFile(new File([await res.blob()], "paper.pdf", { type: "application/pdf" }), hint);
    if (read.parts.length && marksOf(read) === q.marks) await saveParts(key, read);
    return read;
  })();
  readOnce.set(key, job);
  // A dropped connection can be tried again.
  return job.catch(() => (readOnce.delete(key), null));
}
