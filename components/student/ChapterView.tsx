"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useDatabase, useStore } from "@/lib/data/store";
import { studentById } from "@/lib/data/selectors";
import { useNow } from "@/hooks/useNow";
import { NoteViewer, preloadNote } from "@/components/NoteViewer";
import { PageHeader } from "@/components/student/PortalKit";
import { openRecordings } from "@/components/student/ClassesView";
import { useTopicalIndex } from "@/components/student/SyllabusCard";
import { EmptyState, Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { chapterRows, hasChapters, noChapters } from "@/lib/class-chapters";
import { addDays, pkDate, slotKey, useClassLinks, useSchedule } from "@/lib/classes";
import { chapterMarks } from "@/lib/chapter-page";
import { quizPatch, quizSlotFor } from "@/lib/note-quiz";
import { shelvesFor } from "@/lib/note-shelves";
import { levelOfName, readPositions, subjectOfName, type NotePos } from "@/lib/notes-library";
import { useRecordingRows, useStudentAccess } from "@/lib/recordings";
import { paperCodeFor, topicalFor } from "@/lib/syllabus-progress";
import { formatWhen } from "@/lib/time";
import type { Note } from "@/types";

type Row = {
  key: string;
  title: string;
  sub?: string;
  /** The word on the gold button when this row leads. */
  verb: string;
  done?: boolean;
  /** Worth doing next: the first of these carries the page's one gold button. */
  next?: boolean;
  href?: string;
  onClick?: () => void;
  onNear?: () => void;
};

const longDay = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Karachi" });

/**
 * One chapter, everything together (Hamza, 25 Dec 2026): the note, the classes
 * on it, its past paper questions and the marks so far, which used to live in
 * four places. It opens from Notes, so there is no new tab to learn. A part
 * with nothing in it is left out, never shown empty.
 */
export function ChapterView({ bookKey, num }: { bookKey: string; num: string }) {
  const db = useDatabase();
  const store = useStore();
  const nowMs = useNow();
  const { session, profile, updateProfile } = useAuth();
  useSchedule();
  const student = session?.studentId ? studentById(db, session.studentId) : null;
  const [reading, setReading] = useState<{ id: string; title: string; page?: number } | null>(null);
  const [positions, setPositions] = useState<Record<string, NotePos>>({});
  // Read again when a note closes, so its row shows the page they stopped on.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPositions(readPositions());
  }, [reading]);

  const shelf = useMemo(() => (student ? shelvesFor(db, student).find((s) => s.key === bookKey) : undefined), [db, student, bookKey]);
  const book = shelf?.book ?? null;
  const unit = book?.units.find((u) => u.chapters.some(([n]) => n === num));
  const name = unit?.chapters.find(([n]) => n === num)?.[1];

  const index = useTopicalIndex();
  const today = pkDate(nowMs);
  const access = useStudentAccess(session?.studentId ?? null);
  const showClasses = !!student && !access.off && hasChapters(access.chapters);
  const { links } = useClassLinks(addDays(today, -3), today, false, false);
  const { rows: older } = useRecordingRows(showClasses);
  const marks = useMemo(() => (student && book ? chapterMarks(db, student, book, num) : []), [db, student, book, num]);

  if (!student) return null;
  if (!shelf || !book || !unit || !name) {
    return (
      <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
        <EmptyState icon={<Icon.Doc />} title="Chapter not found" message="It isn't on your list. All your chapters are in Notes." action={<Link href="/notes" className={buttonClasses({ fullWidth: true })}>Open Notes</Link>} />
      </div>
    );
  }

  // ---- The notes: the chapter's own, else the one that covers its whole unit.
  const own = shelf.byChapter.get(num) ?? [];
  const notes = own.length ? own : (shelf.byChapter.get(`U${unit.num}`) ?? []);
  const finished = (n: Note) => !!profile.noteQuiz?.[n.id] || (!!positions[n.id] && positions[n.id].page >= positions[n.id].pages);
  function read(n: Note) {
    store.logActivity({ type: "notes_downloaded", title: `${student!.username} opened "${n.fileName}"`, studentId: student!.id, noteId: n.id, link: "/admin/notes" });
    const pos = readPositions()[n.id];
    setReading({ id: n.id, title: n.title, ...(pos && pos.page > 1 && pos.page < pos.pages ? { page: pos.page } : {}) });
  }
  const noteRows: Row[] = notes.map((n) => {
    const pos = positions[n.id];
    const quiz = profile.noteQuiz?.[n.id];
    const done = finished(n);
    return {
      key: n.id,
      title: notes.length > 1 ? n.title.replace(/^\s*\d{1,2}(?:\.\d{1,2}){1,2}[\s.:)·-]*/, "") : "Read the note",
      sub: [
        !own.length ? "This chapter is inside the unit's note." : "",
        done ? "Read." : pos && pos.page > 1 ? `You stopped at page ${pos.page} of ${pos.pages}.` : "",
        quiz ? `Quick check: ${quiz.s} of ${quiz.n}.` : "",
      ].filter(Boolean).join(" "),
      verb: pos && pos.page > 1 && !done ? "Carry on" : "Read",
      done,
      next: !done,
      onClick: () => read(n),
      onNear: () => preloadNote(n.id, n.fileType),
    };
  });

  // ---- The classes on it, newest first. Closed ones are one line with a way to ask.
  const mine = (r: { classId: string; subjectId: string }) =>
    levelOfName(db.classes.find((c) => c.id === r.classId)?.name) === book.level && subjectOfName(db.subjects.find((s) => s.id === r.subjectId)?.name) === book.subject;
  const all = showClasses
    ? [...older, ...links.filter((l) => l.recordingUrl && !older.some((r) => r.key === slotKey(l))).map((l) => ({ key: slotKey(l), date: l.date, classId: l.classId, subjectId: l.subjectId, url: l.recordingUrl! }))].filter(mine)
    : [];
  const placed = chapterRows(all, access.chapters ?? noChapters);
  const onIt = all.filter((r) => placed.get(r.key)?.label.ch === num).sort((a, b) => (a.date < b.date ? 1 : -1));
  const open = new Map(openRecordings(db, student, links, access, older, nowMs).map((r) => [r.key, r.closesAt]));
  const watched = new Set(profile.watched ?? []);
  const missed = new Set(access.missed ?? []);
  const classRows: Row[] = onIt
    .filter((r) => open.has(r.key))
    .map((r) => {
      const seen = watched.has(r.key);
      const lost = missed.has(r.key) && !seen;
      return {
        key: r.key,
        title: onIt.length > 1 ? `Watch class ${placed.get(r.key)!.n}` : "Watch the class",
        sub: `${longDay(r.date)}. ${seen ? "Opened." : lost ? `You missed this one. Open until ${formatWhen(new Date(open.get(r.key)!).toISOString())}.` : `Open until ${formatWhen(new Date(open.get(r.key)!).toISOString())}.`}`,
        verb: "Watch",
        done: seen,
        next: lost,
        href: `/classes?watch=${encodeURIComponent(r.key)}`,
      };
    });
  const shut = onIt.filter((r) => !open.has(r.key)).length;

  // ---- Past paper questions, then the marks so far.
  const topical = topicalFor(index, paperCodeFor(book), num);
  const got = marks.reduce((n, m) => n + m.got, 0);
  const of = marks.reduce((n, m) => n + m.of, 0);
  const rows: Row[] = [
    ...noteRows,
    ...classRows,
    ...(topical
      ? [{ key: "questions", title: "Past paper questions", sub: `${topical.count} on this topic, with the mark scheme.`, verb: "Practise", next: true, href: topical.href }]
      : []),
    ...(marks.length
      ? [{ key: "marks", title: "Your marks so far", sub: `${got} out of ${of}, from ${marks.length === 1 ? marks[0].title : `${marks.length} tests. The latest is ${marks[0].title}`}.`, verb: "See", href: `/results/${marks[0].testId}` }]
      : []),
  ];
  const lead = rows.find((r) => r.next)?.key;
  const slot = reading ? quizSlotFor(db, student, reading.id) : null;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-4 sm:px-6 sm:pt-6">
      <Link href={`/notes?shelf=${encodeURIComponent(bookKey)}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand">
        <Icon.ChevronLeft className="h-4 w-4" /> Notes
      </Link>
      <PageHeader title={name}>{`${shelf.label} ${num}`}</PageHeader>

      {rows.length > 0 ? (
        <ul className="mt-8 space-y-1">
          {rows.map((r) => (
            <li key={r.key}>
              <ChapterRow row={r} lead={r.key === lead} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-base text-ink-2">The note for this chapter shows up here once I&apos;ve taught it.</p>
      )}
      {shut > 0 && (
        <p className="mt-4 text-sm text-ink-3">
          {shut === 1 ? "1 older class on this chapter has closed." : `${shut} older classes on this chapter have closed.`} If you need {shut === 1 ? "it" : "one"}, message me.
        </p>
      )}

      {reading && (
        <NoteViewer
          key={reading.id}
          noteId={reading.id}
          title={reading.title}
          page={reading.page}
          quiz={slot ? { ...slot, last: profile.noteQuiz?.[reading.id] } : undefined}
          onQuiz={(right, total) => updateProfile(quizPatch(reading.id, right, total))}
          onClose={() => setReading(null)}
        />
      )}
    </div>
  );
}

function ChapterRow({ row, lead }: { row: Row; lead: boolean }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-snug text-ink">{row.title}</span>
        {row.sub && <span className="mt-0.5 block text-sm leading-relaxed text-pretty text-ink-2 tabular-nums">{row.sub}</span>}
      </span>
      {lead ? (
        <span aria-hidden className={buttonClasses({ size: "sm", className: "shrink-0" })}>{row.verb}</span>
      ) : row.done ? (
        <Icon.Check className="h-4 w-4 shrink-0 text-ink-3" />
      ) : (
        <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
      )}
    </>
  );
  const className = "row-link -mx-3 flex min-h-16 w-[calc(100%+1.5rem)] items-center gap-4 rounded-tile px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand";
  return row.href ? (
    <Link href={row.href} className={className}>{inner}</Link>
  ) : (
    <button type="button" onClick={row.onClick} onPointerEnter={(e) => e.pointerType === "mouse" && row.onNear?.()} className={className}>{inner}</button>
  );
}
