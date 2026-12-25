"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import type { Database } from "@/lib/data/seed";
import type { Note } from "@/types";
import { NOTE_BOOKS, levelOfName, matchChapter, subjectOfName } from "@/lib/notes-library";
import { addDays, levelOf, pkDate, subjectOf } from "@/lib/timetable";
import { KNOWN_STARTS, REVISION, bookByKey, chapterInfo, chaptersOf, chaptersView, cleanChapters, emptyChapters, notesOff, notesOn, setStart, sortBook, type ChaptersFile, type ChaptersView } from "@/lib/class-chapters";

/**
 * The browser side of class chapters: Hamza's Recordings page reads and
 * changes them; the Notes page tells them when notes are switched on. In the
 * demo everything stays in this browser.
 */

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase().auth.getSession();
  return { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
}

// ---- Demo (preview only) -------------------------------------------------------
const DEMO_KEY = "ht_demo_class_chapters";
/** A sample: every book moves on one chapter a week over the demo's six weeks of recordings. */
function demoSample(nowMs: number): ChaptersFile {
  const f = emptyChapters();
  const today = pkDate(nowMs);
  for (const book of NOTE_BOOKS) {
    const all = chaptersOf(book);
    // Books with a known place lead up to it, so the sample never runs backwards.
    const known = KNOWN_STARTS[book.key]?.[0];
    const end = known ? Math.max(0, all.findIndex((c) => c.num === known.ch)) : 10;
    // Never more weeks than chapters before the known one (the book's first chapters are the floor).
    const weeks = [0, 1, 2, 3, 4, 5].map((w) => addDays(today, -42 + w * 7)).filter((d) => !known || d < known.d).slice(-end || undefined);
    if (known && !end) continue;
    const first = end - weeks.length;
    f.starts[book.key] = weeks.map((d, w) => ({ d, ch: all[Math.min(all.length - 1, first + w)].num, by: "tap" as const }));
  }
  return f;
}
export function demoChapters(nowMs = Date.now()): ChaptersFile {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) return cleanChapters(JSON.parse(raw));
  } catch {}
  return demoSample(nowMs);
}
function saveDemo(f: ChaptersFile) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(f));
  } catch {}
}

/** The demo student's view (the real one comes from /api/recordings/student). */
export function demoChaptersView(db: Pick<Database, "classes" | "subjects">, classIds: string[]): ChaptersView {
  const f = demoChapters();
  const mine = db.classes.filter((c) => classIds.includes(c.id));
  return chaptersView(f, mine.flatMap((c) => db.subjects.map((s) => ({ classId: c.id, subjectId: s.id, level: levelOf(c), subject: subjectOf(s) }))));
}

// ---- Teacher -----------------------------------------------------------------------

export type ChapterAct =
  | { action: "start"; book: string; date: string; ch: string; key?: string }
  | { action: "one"; key: string; ch: string | null }
  | { action: "confirm"; book: string; rows: Array<{ key: string; ch: string | null }> }
  | { action: "show"; on: boolean };

/** Hamza's Recordings page: the chapters file, and one call per change (shown at once, saved behind). */
export function useClassChapters() {
  const [file, setFile] = useState<ChaptersFile | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    if (DEMO) {
      setFile(demoChapters());
      return;
    }
    try {
      const res = await fetch("/api/class-chapters", { headers: await authHeader(), cache: "no-store" });
      const j = (await res.json()) as { file: ChaptersFile | null };
      if (res.ok) setFile(j.file ? cleanChapters(j.file) : emptyChapters());
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /** Returns an error to show, or null when saved. */
  const act = useCallback(
    async (a: ChapterAct): Promise<string | null> => {
      const before = file ?? emptyChapters();
      const next = cleanChapters(JSON.parse(JSON.stringify(before)));
      if (a.action === "start") {
        if (a.key) delete next.one[a.key];
        setStart(next, a.book, a.date, a.ch, "tap");
      } else if (a.action === "confirm") sortBook(next, a.book, a.rows, pkDate(Date.now()));
      else if (a.action === "show") {
        if (a.on) next.show = true;
        else delete next.show;
      } else if (a.ch === null) delete next.one[a.key];
      else next.one[a.key] = a.ch;
      setFile(next);
      if (DEMO) {
        saveDemo(next);
        return null;
      }
      try {
        const res = await fetch("/api/class-chapters", {
          method: "POST",
          headers: { ...(await authHeader()), "Content-Type": "application/json" },
          body: JSON.stringify(a),
        });
        const j = (await res.json().catch(() => ({}))) as { file?: ChaptersFile; error?: string };
        if (!res.ok || !j.file) {
          setFile(before);
          return j.error ?? "Couldn't save the chapter. Try again.";
        }
        setFile(cleanChapters(j.file));
        return null;
      } catch {
        setFile(before);
        return "No connection. Check the internet and try again.";
      }
    },
    [file],
  );
  return { file, failed, act, reload: load };
}

// ---- Notes switched on or off ---------------------------------------------------------

export type FoundChapter = { book: string; ch: string; note: string };

/** The chapters these notes are, in each book they are shared with (whole-unit notes and handouts don't count). */
export function chaptersOfNotes(db: Pick<Database, "noteAssignments" | "classes" | "subjects">, notes: Array<Pick<Note, "id" | "title" | "fileName">>): FoundChapter[] {
  const out: FoundChapter[] = [];
  for (const n of notes) {
    const books = new Set<string>();
    // Only notes given to one level and subject (every upload is): a note shared with a whole
    // batch could match a chapter in several levels' books and move classes it isn't for.
    for (const a of db.noteAssignments.filter((x) => x.noteId === n.id && x.classId && x.subjectId)) {
      const level = levelOfName(db.classes.find((c) => c.id === a.classId)?.name);
      const subject = subjectOfName(db.subjects.find((s) => s.id === a.subjectId)?.name);
      const book = NOTE_BOOKS.find((b) => b.level === level && b.subject === subject);
      if (book) books.add(book.key);
    }
    for (const key of books) {
      const book = bookByKey(key)!;
      const m = matchChapter(book, n.title, n.fileName);
      if (m && !m.unit) out.push({ book: key, ch: m.num, note: n.id });
    }
  }
  return out;
}

/**
 * Tell the recordings these notes are now showing to students. Returns a
 * short line for the toast when a class moved on ("AS Economics recordings
 * are on 3.3 from today."), else "". Never throws.
 */
export async function tellNotesOn(found: FoundChapter[]): Promise<string> {
  if (!found.length) return "";
  let moved: Array<{ bookKey: string; ch: string }> = [];
  if (DEMO) {
    const f = demoChapters();
    moved = notesOn(f, pkDate(Date.now()), found.map((x) => ({ bookKey: x.book, ch: x.ch, note: x.note })));
    if (moved.length) saveDemo(f);
  } else {
    try {
      const res = await fetch("/api/class-chapters", {
        method: "POST",
        headers: { ...(await authHeader()), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "notes-on", found }),
      });
      const j = (await res.json().catch(() => ({}))) as { moved?: typeof moved };
      moved = j.moved ?? [];
    } catch {}
  }
  return movedLine(moved);
}

export function movedLine(moved: Array<{ bookKey: string; ch: string }>) {
  const parts = moved.flatMap((m) => {
    const book = bookByKey(m.bookKey);
    const c = book && chapterInfo(book, m.ch);
    return book && c ? [`${book.level === "IGCSE and O Level" ? "IGCSE / O Level" : book.level} ${book.subject} on ${c.num}`] : [];
  });
  if (!parts.length) return "";
  return ` Recordings now show ${parts.join(", ")} from today.`;
}

/** Notes hidden again: take back what switching them on moved. Never throws. */
export async function tellNotesOff(noteIds: string[]) {
  if (!noteIds.length) return;
  if (DEMO) {
    const f = demoChapters();
    if (notesOff(f, noteIds)) saveDemo(f);
    return;
  }
  try {
    await fetch("/api/class-chapters", {
      method: "POST",
      headers: { ...(await authHeader()), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "notes-off", notes: noteIds }),
    });
  } catch {}
}

export { REVISION };
