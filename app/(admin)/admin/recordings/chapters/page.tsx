"use client";

import { useMemo } from "react";
import { useDatabase } from "@/lib/data/store";
import { PageHeader } from "@/components/admin/PageHeader";
import { ChapterSorter, type SortClass } from "@/components/admin/ChapterSorter";
import { useRecordingRows } from "@/lib/recordings";
import { useClassChapters } from "@/lib/class-chapters-client";
import { bookOf } from "@/lib/class-chapters";
import { LEVEL_LABEL, levelOf, type LevelKey } from "@/lib/classes";
import { subjectOf } from "@/lib/timetable";

const LEVELS: LevelKey[] = ["O", "AS", "A2"];
const SUBJECTS = ["Accounting", "Business", "Economics"];

/** Put every class recording under its chapter, one class at a time. */
export default function SortByChapterPage() {
  const db = useDatabase();
  const { rows, ready, reload } = useRecordingRows(true);
  const { file, failed, act, reload: reloadFile } = useClassChapters();
  const classes: SortClass[] = useMemo(() => {
    const out = new Map<string, SortClass & { order: number }>();
    for (const r of rows) {
      const cls = db.classes.find((c) => c.id === r.classId);
      const sub = db.subjects.find((s) => s.id === r.subjectId);
      const level = cls ? levelOf(cls) : null;
      const book = bookOf(level, sub ? subjectOf(sub) : null);
      if (!book || !level) continue;
      const c = out.get(book.key) ?? { id: book.key, label: `${LEVEL_LABEL[level]} ${book.subject}`, level: LEVEL_LABEL[level], book, rows: [], order: LEVELS.indexOf(level) * 10 + SUBJECTS.indexOf(book.subject) };
      c.rows.push({ key: r.key, date: r.date, url: r.url });
      out.set(book.key, c);
    }
    return [...out.values()].sort((a, b) => a.order - b.order).map((c) => ({ ...c, rows: c.rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)) }));
  }, [rows, db]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 *:max-w-4xl">
      <PageHeader title="Sort by chapter" back={{ href: "/admin/recordings", label: "Recordings" }} />
      {ready === false || failed ? (
        <p className="text-base text-ink-2">
          Couldn&apos;t load the {failed ? "chapters" : "recordings"}.{" "}
          <button type="button" className="font-semibold text-ink underline" onClick={() => void (failed ? reloadFile() : reload())}>Try again</button>
        </p>
      ) : ready && file ? (
        <ChapterSorter classes={classes} file={file} act={act} />
      ) : (
        <p className="text-base text-ink-3">Loading recordings…</p>
      )}
    </div>
  );
}
