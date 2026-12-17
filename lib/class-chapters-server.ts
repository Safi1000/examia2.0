import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanChapters, emptyChapters, notesOn, notesOff, type ChaptersFile } from "@/lib/class-chapters";
import { pkDate } from "@/lib/timetable";

/**
 * Server side of class chapters (rules in lib/class-chapters.ts): one small
 * private file next to recordings.json, read and saved the same careful way
 * (a failed read never counts as "no file", so a save can't wipe it).
 */

const BUCKET = "teacher";
const FILE = "class-chapters.json";
/** Classes set on their own, kept: the file can never grow without end. */
const ONE_CAP = 3_000;

type Sb = SupabaseClient;

let bucketReady = false;
async function ensureBucket(sb: Sb) {
  if (bucketReady) return;
  const { data } = await sb.storage.getBucket(BUCKET);
  if (!data) await sb.storage.createBucket(BUCKET, { public: false });
  bucketReady = true;
}

/** For showing: anything unreadable shows as "nothing set yet", never an error page. */
export async function readChapters(sb: Sb): Promise<ChaptersFile> {
  try {
    await ensureBucket(sb);
    const { data } = await sb.storage.from(BUCKET).download(FILE);
    if (!data) return emptyChapters();
    return cleanChapters(JSON.parse(await data.text()));
  } catch {
    return emptyChapters();
  }
}

async function readForSave(sb: Sb): Promise<ChaptersFile> {
  await ensureBucket(sb);
  const { data } = await sb.storage.from(BUCKET).download(FILE);
  if (data) {
    const text = await data.text();
    try {
      return cleanChapters(JSON.parse(text));
    } catch {
      if (!text.trim()) return emptyChapters();
      throw new Error("Couldn't read the saved chapters just now. Nothing was changed. Try again.");
    }
  }
  const { data: files, error } = await sb.storage.from(BUCKET).list("", { search: FILE });
  if (!error && files && !files.some((f) => f.name === FILE)) return emptyChapters();
  throw new Error("Couldn't read the saved chapters just now. Nothing was changed. Try again.");
}

let queue: Promise<unknown> = Promise.resolve();
/** Read the latest file, change it, write it back; one at a time in this server. */
export function mutateChapters<T>(sb: Sb, change: (f: ChaptersFile) => T): Promise<{ file: ChaptersFile; out: T }> {
  const job = async () => {
    const f = await readForSave(sb);
    const out = change(f);
    const keys = Object.keys(f.one);
    if (keys.length > ONE_CAP) for (const k of keys.sort().slice(0, keys.length - ONE_CAP)) delete f.one[k];
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(FILE, new Blob([JSON.stringify(f)], { type: "application/json" }), { contentType: "application/json", upsert: true });
    if (error) throw new Error(error.message);
    return { file: f, out };
  };
  const next = queue.then(job, job);
  queue = next.catch(() => {});
  return next;
}

/**
 * Notes switched on for students (or published straight to them): move each
 * class on to that chapter from today, if it is ahead. Never throws: a
 * chapter hiccup must not fail a notes action.
 */
export async function chaptersFromNotes(sb: Sb, found: Array<{ bookKey: string; ch: string; note: string }>, now = Date.now()) {
  if (!found.length) return [];
  try {
    return (await mutateChapters(sb, (f) => notesOn(f, pkDate(now), found))).out;
  } catch (e) {
    console.error("[class chapters] notes on", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Those notes were hidden again: take back the chapter starts they made. */
export async function chaptersNotesHidden(sb: Sb, noteIds: string[]) {
  if (!noteIds.length) return false;
  try {
    const f = await readChapters(sb);
    const ids = new Set(noteIds);
    // Only write when something would change (most hides touch nothing).
    if (!Object.values(f.starts).some((l) => l.some((s) => s.by === "notes" && s.note && ids.has(s.note)))) return false;
    return (await mutateChapters(sb, (f) => notesOff(f, noteIds))).out;
  } catch (e) {
    console.error("[class chapters] notes off", e instanceof Error ? e.message : e);
    return false;
  }
}
