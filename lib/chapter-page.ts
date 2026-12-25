import type { Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { submissionsForStudent, testById } from "@/lib/data/selectors";
import { levelOfName, matchChapter, subjectOfName, type NoteBook } from "@/lib/notes-library";
import { topicMastery } from "@/lib/scoring";

/** One place for each chapter: its note, its classes, its past paper questions and the marks so far. */
export const chapterHref = (bookKey: string, num: string) => `/notes/chapter?b=${encodeURIComponent(bookKey)}&c=${encodeURIComponent(num)}`;

export interface ChapterMarks {
  testId: string;
  title: string;
  at: string;
  got: number;
  of: number;
}

/**
 * What a student got on this chapter in each marked test, newest first. A
 * question counts when its topic is this chapter's name or number, so a test
 * tagged only "Full syllabus" adds nothing rather than something wrong.
 */
export function chapterMarks(db: Database, student: Student, book: NoteBook, num: string): ChapterMarks[] {
  return submissionsForStudent(db, student.id)
    .filter((s) => s.status === "released")
    .flatMap((s) => {
      const t = testById(db, s.testId);
      if (!t || subjectOfName(t.subject) !== book.subject) return [];
      const level = levelOfName(db.classes.find((c) => c.id === t.classId)?.name);
      if (level && level !== book.level) return [];
      const mine = topicMastery([t], [s]).filter((m) => {
        const ch = matchChapter(book, m.name);
        return !!ch && !ch.unit && ch.num === num;
      });
      const of = mine.reduce((n, m) => n + m.available, 0);
      if (!of) return [];
      return [{ testId: t.id, title: t.title, at: s.releasedAt ?? s.submittedAt ?? "", got: mine.reduce((n, m) => n + m.awarded, 0), of }];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
