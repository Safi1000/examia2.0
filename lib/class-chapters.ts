/**
 * Which chapter each class was on, so every recording carries its chapter
 * name and students can find recordings chapter by chapter.
 *
 * A recording is only a video, so the portal is told the chapter in three
 * ways, in this order:
 *   1. "Just this class": Hamza set one class on its own (a revision or test
 *      class, or a class that went back to an old chapter).
 *   2. The latest chapter start on or before the class's day. A start comes
 *      from Hamza's tap (New chapter, or Change "from this class on"), or from
 *      switching a chapter's notes on for students (forward only).
 *   3. Nothing known: the recording has no chapter yet ("Not sorted yet").
 *
 * A class with no start of its own keeps the chapter of the class before it.
 *
 * The state is one private JSON file (Storage bucket "teacher",
 * class-chapters.json), apart from recordings.json so a chapter change can
 * never touch who may watch what. Keyed by notes book ("as-economics"), not
 * by database ids, so it reads the same everywhere.
 */
import { NOTE_BOOKS, type NoteBook, type NoteLevel } from "@/lib/notes-catalog";
import type { LevelKey, SubjectKey } from "@/lib/timetable";

/** A revision or test class: not a chapter. */
export const REVISION = "rev";

export interface ChapterStart {
  /** Pakistan date the chapter starts (classes on or after it). */
  d: string;
  /** Chapter number in the notes book ("3.2", "3.1.5"). */
  ch: string;
  /** Where it came from: Hamza's tap, or a notes switch (with the note's id, so hiding it again takes it back). */
  by?: "tap" | "notes";
  note?: string;
}

export interface ChaptersFile {
  v: 1;
  /** Per notes book: chapter starts, oldest first. */
  starts: Record<string, ChapterStart[]>;
  /** Per recording (slot key "date|class|subject"): set on its own. */
  one: Record<string, string>;
  /** Per notes book: the day Hamza went through its classes and said the sorting is right. */
  ok?: Record<string, string>;
  /** Hamza's own switch: students can see the chapters of the books that are sorted. */
  show?: boolean;
}

export const emptyChapters = (): ChaptersFile => ({ v: 1, starts: {}, one: {} });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NUM = /^\d{1,2}(?:\.\d{1,2}){0,2}$/;
const okCh = (c: unknown): c is string => typeof c === "string" && (c === REVISION || NUM.test(c));

/** A tidy copy of whatever was stored, so a bad file can never break a page. */
export function cleanChapters(v: unknown): ChaptersFile {
  const x = (v ?? {}) as Partial<ChaptersFile>;
  const out = emptyChapters();
  if (x.starts && typeof x.starts === "object")
    for (const [book, list] of Object.entries(x.starts)) {
      if (!NOTE_BOOKS.some((b) => b.key === book) || !Array.isArray(list)) continue;
      const tidy = list
        .filter((s) => s && typeof s.d === "string" && DATE.test(s.d) && okCh(s.ch) && s.ch !== REVISION)
        .map((s) => ({ d: s.d, ch: s.ch, ...(s.by === "notes" || s.by === "tap" ? { by: s.by } : {}), ...(typeof s.note === "string" ? { note: s.note.slice(0, 64) } : {}) }));
      if (tidy.length) out.starts[book] = sortStarts(tidy);
    }
  if (x.one && typeof x.one === "object") for (const [k, c] of Object.entries(x.one)) if (okCh(c) && /^\d{4}-\d{2}-\d{2}\|/.test(k)) out.one[k] = c;
  if (x.ok && typeof x.ok === "object") {
    const ok = Object.fromEntries(Object.entries(x.ok).filter(([k, d]) => NOTE_BOOKS.some((b) => b.key === k) && typeof d === "string" && DATE.test(d)));
    if (Object.keys(ok).length) out.ok = ok;
  }
  if (x.show === true) out.show = true;
  return out;
}

/** One start per day (the later one wins), oldest first. */
function sortStarts(list: ChapterStart[]) {
  const byDay = new Map<string, ChapterStart>();
  for (const s of list) byDay.set(s.d, s);
  return [...byDay.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}

/**
 * Where each class was, in Hamza's own words (notes/PACING.md, 28 Nov 2026,
 * and 9 Dec 2026). Used until the file says otherwise: a tap or a notes
 * switch on or after the same day wins. Older classes stay "Not sorted yet"
 * until Hamza sets them.
 */
export const KNOWN_STARTS: Record<string, ChapterStart[]> = {
  "a2-economics": [{ d: "2026-11-28", ch: "7.5" }],
  "a2-business": [{ d: "2026-11-28", ch: "6.2.2" }, { d: "2026-12-01", ch: "7.1" }],
  "a2-accounting": [{ d: "2026-11-28", ch: "3.1.5" }],
  "as-business": [{ d: "2026-12-09", ch: "2.1" }],
  "as-economics": [{ d: "2026-12-09", ch: "3.2" }],
};

// ---- Books and chapters -----------------------------------------------------

const LEVEL_BOOK: Record<LevelKey, NoteLevel> = { O: "IGCSE and O Level", AS: "AS", A2: "A2" };
export const bookOf = (level: LevelKey | null, subject: SubjectKey | null): NoteBook | null =>
  (level && subject && NOTE_BOOKS.find((b) => b.level === LEVEL_BOOK[level] && b.subject === subject)) || null;
export const bookByKey = (key: string) => NOTE_BOOKS.find((b) => b.key === key) ?? null;

export interface ChapterInfo {
  num: string;
  name: string;
  unit: string;
  unitName: string;
  /** Place in the book (teaching order). */
  i: number;
}

const flatMemo = new WeakMap<NoteBook, ChapterInfo[]>();
/** Every chapter of a book, in teaching order. */
export function chaptersOf(book: NoteBook): ChapterInfo[] {
  let out = flatMemo.get(book);
  if (!out) {
    out = book.units.flatMap((u) => u.chapters.map(([num, name]) => ({ num, name, unit: u.num, unitName: u.name, i: 0 })));
    out.forEach((c, i) => (c.i = i));
    flatMemo.set(book, out);
  }
  return out;
}
export const chapterInfo = (book: NoteBook, num: string | null) => (num ? chaptersOf(book).find((c) => c.num === num) ?? null : null);
/** The chapter after this one, or null at the end of the book. */
export function nextChapter(book: NoteBook, num: string | null): ChapterInfo | null {
  const all = chaptersOf(book);
  if (!num) return null;
  const at = all.findIndex((c) => c.num === num);
  return at >= 0 ? all[at + 1] ?? null : null;
}

/** The file's starts for a book, with the known ones underneath (until Hamza has sorted the book: then only the file counts). */
export function startsFor(f: ChaptersFile, bookKey: string): ChapterStart[] {
  const own = f.starts[bookKey] ?? [];
  const known = f.ok?.[bookKey] ? [] : (KNOWN_STARTS[bookKey] ?? []);
  if (!known.length) return own;
  const days = new Set(own.map((s) => s.d));
  return sortStarts([...known.filter((s) => !days.has(s.d)), ...own]);
}

/** The chapter a book was on that day (the latest start on or before it). */
export function chapterAt(f: ChaptersFile, bookKey: string, date: string): string | null {
  let ch: string | null = null;
  for (const s of startsFor(f, bookKey)) {
    if (s.d > date) break;
    ch = s.ch;
  }
  return ch;
}

/** One class: set on its own, else carried from its chapter start. */
export function chapterOfClass(f: ChaptersFile, bookKey: string, key: string, date: string): { ch: string | null; own: boolean } {
  const one = f.one[key];
  if (one) return { ch: one, own: true };
  return { ch: chapterAt(f, bookKey, date), own: false };
}

// ---- Changes (pure: the server applies them to a fresh read) ----------------

/** Start a chapter from this day on. Setting what it already carries removes the start, so the file stays small. */
export function setStart(f: ChaptersFile, bookKey: string, date: string, ch: string, by: ChapterStart["by"] = "tap", note?: string) {
  const list = (f.starts[bookKey] ?? []).filter((s) => s.d !== date);
  f.starts[bookKey] = list;
  if (chapterAt(f, bookKey, addDay(date, -1)) !== ch || (KNOWN_STARTS[bookKey] ?? []).some((s) => s.d === date)) {
    list.push({ d: date, ch, ...(by ? { by } : {}), ...(note ? { note } : {}) });
    f.starts[bookKey] = sortStarts(list);
  }
  if (!f.starts[bookKey].length) delete f.starts[bookKey];
}

/**
 * Hamza went through a book's classes and said they are right: the whole list
 * becomes the book's chapter starts in one go. Classes before the first known
 * chapter stay unsorted; a class with no chapter after that carries on from the
 * one before it, as everywhere else. Later starts than the last class are kept.
 */
export function sortBook(f: ChaptersFile, bookKey: string, rows: Array<{ key: string; ch: string | null }>, today: string) {
  const list = rows.map((r) => ({ ...r, d: r.key.split("|")[0] })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  if (!list.length) return;
  const last = list[list.length - 1].d;
  const later = (f.starts[bookKey] ?? []).filter((s) => s.d > last);
  const starts: ChapterStart[] = [];
  let now: string | null = null;
  for (const r of list) {
    delete f.one[r.key];
    if (r.ch === REVISION) f.one[r.key] = REVISION;
    else if (r.ch && r.ch !== now) {
      starts.push({ d: r.d, ch: r.ch, by: "tap" });
      now = r.ch;
    }
  }
  const all = sortStarts([...starts, ...later]);
  if (all.length) f.starts[bookKey] = all;
  else delete f.starts[bookKey];
  f.ok = { ...f.ok, [bookKey]: today };
}

/**
 * What each class has covered: its chapters in order, with the day each began.
 * The one record the tools read before writing notes, tests or homework, so
 * nobody has to ask Hamza again. No students and no recordings in it.
 */
export function taughtSoFar(f: ChaptersFile) {
  const out: Record<string, { sorted: boolean; now: string; chapters: Array<{ ch: string; name: string; from: string }> }> = {};
  for (const b of NOTE_BOOKS) {
    const chapters = startsFor(f, b.key).flatMap((s) => {
      const c = chapterInfo(b, s.ch);
      return c ? [{ ch: c.num, name: c.name, from: s.d }] : [];
    });
    if (chapters.length) out[b.key] = { sorted: !!f.ok?.[b.key], now: chapters[chapters.length - 1].ch, chapters };
  }
  return out;
}

/** Whether students may see this book's chapters: Hamza sorted it, and the switch is on. */
export const chaptersOpenTo = (f: ChaptersFile, bookKey: string) => (CHAPTERS_FOR_STUDENTS || f.show === true) && !!f.ok?.[bookKey];

/**
 * Notes for these chapters were switched on (or published) for students
 * today. Moves a book on only when the chapter is ahead of where the class
 * is, so publishing old notes never sends recordings backwards. Returns the
 * books it moved, for the toast.
 */
export function notesOn(f: ChaptersFile, today: string, found: Array<{ bookKey: string; ch: string; note: string }>) {
  const moved: Array<{ bookKey: string; ch: string }> = [];
  const byBook = new Map<string, Array<{ ch: string; note: string }>>();
  for (const x of found) byBook.set(x.bookKey, [...(byBook.get(x.bookKey) ?? []), x]);
  for (const [bookKey, list] of byBook) {
    const book = bookByKey(bookKey);
    if (!book) continue;
    const now = chapterInfo(book, chapterAt(f, bookKey, today));
    // Nothing known yet: the class can't be placed by a switch alone (Hamza sets it once).
    if (!now) continue;
    const ahead = list
      .map((x) => ({ ...x, info: chapterInfo(book, x.ch) }))
      .filter((x) => x.info && x.info.i > now.i)
      .sort((a, b) => a.info!.i - b.info!.i)[0];
    if (!ahead) continue;
    setStart(f, bookKey, today, ahead.ch, "notes", ahead.note);
    moved.push({ bookKey, ch: ahead.ch });
  }
  return moved;
}

/** Those notes were hidden again: take back any start they made (an Undo). */
export function notesOff(f: ChaptersFile, noteIds: string[]) {
  const ids = new Set(noteIds);
  let changed = false;
  for (const [k, list] of Object.entries(f.starts)) {
    const keep = list.filter((s) => !(s.by === "notes" && s.note && ids.has(s.note)));
    if (keep.length !== list.length) {
      changed = true;
      if (keep.length) f.starts[k] = keep;
      else delete f.starts[k];
    }
  }
  return changed;
}

function addDay(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---- What students get --------------------------------------------------------

/** A chapter as students see it: everything needed to show and group it, no catalog needed (the app has none). */
export interface ChapterLabel {
  ch: string;
  name: string;
  unit: string;
  unitName: string;
  i: number;
}
export const REVISION_LABEL: ChapterLabel = { ch: REVISION, name: "Revision and tests", unit: "", unitName: "", i: 100_000 };

/**
 * The students' part: per "classId|subjectId" their chapter starts (with
 * names), and classes set on their own. Only for the levels given.
 */
export interface ChaptersView {
  starts: Record<string, Array<{ d: string } & ChapterLabel>>;
  one: Record<string, ChapterLabel>;
}
export const noChapters: ChaptersView = { starts: {}, one: {} };

/**
 * Chapters for students. Off here (Hamza, 11 Dec): Hamza turns them on with the
 * switch on the Sort by chapter page (the file's `show`), and only the books
 * already sorted are shown (chaptersOpenTo). The site and the app both follow,
 * since the app gets chapters from the site.
 */
export const CHAPTERS_FOR_STUDENTS = false;

/** Whether a chapters view has anything in it (the By chapter switch shows only then). */
export const hasChapters = (v: ChaptersView | null | undefined) => !!v && (Object.keys(v.starts).length > 0 || Object.keys(v.one).length > 0);

export function labelOf(book: NoteBook, ch: string): ChapterLabel | null {
  if (ch === REVISION) return REVISION_LABEL;
  const c = chapterInfo(book, ch);
  return c ? { ch: c.num, name: c.name, unit: c.unit, unitName: c.unitName, i: c.i } : null;
}

export function chaptersView(
  f: ChaptersFile,
  pairs: Array<{ classId: string; subjectId: string; level: LevelKey | null; subject: SubjectKey | null }>,
): ChaptersView {
  const out: ChaptersView = { starts: {}, one: {} };
  const bookOfPair = new Map<string, NoteBook>();
  for (const p of pairs) {
    const book = bookOf(p.level, p.subject);
    if (!book) continue;
    bookOfPair.set(`${p.classId}|${p.subjectId}`, book);
    const list = startsFor(f, book.key).flatMap((s) => {
      const l = labelOf(book, s.ch);
      return l ? [{ d: s.d, ...l }] : [];
    });
    if (list.length) out.starts[`${p.classId}|${p.subjectId}`] = list;
  }
  for (const [key, ch] of Object.entries(f.one)) {
    const [, classId, subjectId] = key.split("|");
    const book = bookOfPair.get(`${classId}|${subjectId}`);
    const l = book && labelOf(book, ch);
    if (l) out.one[key] = l;
  }
  return out;
}

/** The same view with only the books students may see (sorted, and the switch on). */
export const studentChaptersView = (f: ChaptersFile, pairs: Parameters<typeof chaptersView>[1]) =>
  chaptersView(
    f,
    pairs.filter((p) => {
      const book = bookOf(p.level, p.subject);
      return !!book && chaptersOpenTo(f, book.key);
    }),
  );

/**
 * Each recording's chapter and its class number in that chapter (Class 1,
 * Class 2, … by date). Same answer for the teacher and every student, since
 * it counts every recording of that level and subject.
 */
export function chapterRows<R extends { key: string; date: string; classId: string; subjectId: string }>(rows: R[], v: ChaptersView) {
  const out = new Map<string, { label: ChapterLabel; n: number } | null>();
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const count = new Map<string, number>();
  for (const r of sorted) {
    const pair = `${r.classId}|${r.subjectId}`;
    let label: ChapterLabel | null = v.one[r.key] ?? null;
    if (!label) for (const s of v.starts[pair] ?? []) {
      if (s.d > r.date) break;
      label = s;
    }
    if (!label) {
      out.set(r.key, null);
      continue;
    }
    const c = `${pair}|${label.ch}`;
    const n = (count.get(c) ?? 0) + 1;
    count.set(c, n);
    out.set(r.key, { label: { ch: label.ch, name: label.name, unit: label.unit, unitName: label.unitName, i: label.i }, n });
  }
  return out;
}

/** One class's chapter without counting (no class number): Home's to-do and the timetable. */
export function labelAt(v: ChaptersView, r: { key: string; date: string; classId: string; subjectId: string }): ChapterLabel | null {
  let label: ChapterLabel | null = v.one[r.key] ?? null;
  if (!label) for (const s of v.starts[`${r.classId}|${r.subjectId}`] ?? []) {
    if (s.d > r.date) break;
    label = s;
  }
  return label;
}

/** "3.2 Methods and effects …", or "Revision and tests". */
export const chapterLine = (l: ChapterLabel) => (l.ch === REVISION ? l.name : `${l.ch} ${l.name}`);
