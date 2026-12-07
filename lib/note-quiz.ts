/**
 * Notes: who read what, and the quick check at the end of a note.
 *
 * Reading comes from the activity tracker (pages seen and seconds per note,
 * kept per month on the server; see lib/activity.ts). Quick check scores are
 * kept in the student's own profile (`noteQuiz`, by note id), so no database
 * change is needed. Questions are Hamza's own flashcards for that chapter
 * (public/quiz/<book key>/<slot>.json, made by scripts/build-note-quiz.ts):
 * the right answer is the card's, the wrong ones are answers to other cards
 * of the same topic. Marked by the site, never by Hamza.
 */
import type { NoteActivity } from "@/lib/activity";
import type { Profile } from "@/lib/profile";
import type { Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { shelvesFor } from "@/lib/note-shelves";

/** A quick check result: right answers, out of how many, when, and how many times it was done. */
export type NoteQuiz = { s: number; n: number; at: number; tries?: number };

/** Questions in one quick check. */
export const QUIZ_LENGTH = 5;
/** Quick check results kept per student (newest). */
const KEEP = 120;

export type ReadState = "read" | "opened" | null;

/**
 * Read: most of the pages seen (60%), or 5 minutes on a note whose page count
 * isn't known, or the quick check done. Opened: anything less.
 */
export function readState(a: NoteActivity | undefined, quiz: NoteQuiz | undefined): ReadState {
  if (quiz) return "read";
  if (!a) return null;
  const pages = a.p.length;
  if (a.t > 0 ? pages >= Math.max(1, Math.ceil(a.t * 0.6)) : a.s >= 300) return "read";
  return pages > 0 || a.s >= 20 ? "opened" : null;
}

/** "12 min", "1 h 5 min", "under 1 min". */
export function minutesLabel(sec: number) {
  if (sec < 60) return "under 1 min";
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/** The profile change that saves a quick check result (the latest one counts; tries add up). */
export function quizPatch(noteId: string, right: number, of: number) {
  return (p: Profile): Partial<Profile> => {
    const before = p.noteQuiz?.[noteId];
    const all: Record<string, NoteQuiz> = { ...(p.noteQuiz ?? {}), [noteId]: { s: right, n: of, at: Date.now(), tries: (before?.tries ?? 0) + 1 } };
    const kept = Object.entries(all)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, KEEP);
    return { noteQuiz: Object.fromEntries(kept) };
  };
}

/** Where this note's quick check lives for this student: its book and chapter slot, or null (no cards). */
export function quizSlotFor(db: Parameters<typeof shelvesFor>[0], student: Student, noteId: string): { book: string; slot: string } | null {
  for (const s of shelvesFor(db, student)) {
    if (!s.book) continue;
    for (const [slot, list] of s.byChapter) if (list.some((n) => n.id === noteId)) return { book: s.book.key, slot };
  }
  return null;
}

/** Every student who can read this note (its assignments), for the teacher's "who read it". */
export function noteReaders(db: Database, noteId: string, students: Student[]): Student[] {
  return students.filter((st) => shelvesFor(db, st).some((s) => [...s.byChapter.values(), s.more].some((list) => list.some((n) => n.id === noteId))));
}

// ---- Building a quick check -------------------------------------------------------

export type QuizCard = { q: string; a: string; t?: string };
export type QuizFile = { cards: QuizCard[]; extra: string[] };
export type QuizQuestion = { q: string; options: string[]; right: number; tip?: string };

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((w) => w.length > 2));
/** How alike two answers are (shared words over all words). */
function alike(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Five questions, each with four answers: the card's own and three answers to
 * other cards. An answer too like the right one (it could also be right) is
 * never used as a wrong one.
 */
export function buildQuiz(file: QuizFile, rnd: () => number = Math.random, length = QUIZ_LENGTH): QuizQuestion[] {
  const cards = file.cards.filter((c) => c.q && c.a);
  const answers = [...new Set([...cards.map((c) => c.a), ...file.extra])];
  const out: QuizQuestion[] = [];
  for (const card of shuffle(cards, rnd)) {
    if (out.length >= length) break;
    const wrong = shuffle(
      answers.filter((a) => a !== card.a && alike(a, card.a) < 0.45),
      rnd,
    ).slice(0, 3);
    if (wrong.length < 3) continue;
    const options = shuffle([card.a, ...wrong], rnd);
    out.push({ q: card.q, options, right: options.indexOf(card.a), tip: card.t });
  }
  return out;
}
