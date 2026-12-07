"use client";

import { useMemo, useState } from "react";
import type { Note, Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { Button, Card, Modal } from "@/components/ui";
import { panelTitle } from "@/components/admin/surface";
import { cn } from "@/lib/cn";
import { useNow } from "@/hooks/useNow";
import { displayName, isTestAccount } from "@/lib/display-name";
import { archivedCohortIds } from "@/lib/data/selectors";
import { shelvesFor } from "@/lib/note-shelves";
import { useActivity } from "@/lib/activity-admin";
import { TRACKING_SINCE, type NoteActivity } from "@/lib/activity";
import { useStudentProfiles } from "@/lib/student-profiles";
import { minutesLabel, readState, type NoteQuiz, type ReadState } from "@/lib/note-quiz";

/**
 * Hamza's view of who reads the notes (Notes page): per note, who read it,
 * who only opened it and who never did, with the quick check score; and for
 * the whole class, who has been reading lately and who hasn't. Students are
 * never told any of this is counted.
 */

export type ReaderRow = { st: Student; state: ReadState; sec: number; pages: number; total: number; quiz?: NoteQuiz; at: number };

/** Days counted as "lately" in the summary. */
const LATELY_DAYS = 30;

export function useNotesReading(db: Database) {
  const nowMs = useNow();
  const { data, error } = useActivity(TRACKING_SINCE, db);
  const profiles = useStudentProfiles();
  const students = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.students.filter((s) => !off.has(s.cohortId) && !isTestAccount(s));
  }, [db]);

  // Which current students can see each note: one pass over the shelves, not one per note.
  const audience = useMemo(() => {
    const m = new Map<string, Student[]>();
    for (const st of students) {
      const seen = new Set<string>();
      for (const s of shelvesFor(db, st)) for (const list of [...s.byChapter.values(), s.more]) for (const n of list) seen.add(n.id);
      for (const id of seen) m.set(id, [...(m.get(id) ?? []), st]);
    }
    return m;
  }, [db, students]);

  const rowsFor = (noteId: string): ReaderRow[] => {
    const order: Record<string, number> = { read: 0, opened: 1, none: 2 };
    return (audience.get(noteId) ?? [])
      .map((st) => {
        const a: NoteActivity | undefined = data?.[st.id]?.notes[noteId];
        const quiz = profiles[st.id]?.noteQuiz?.[noteId];
        return { st, state: readState(a, quiz), sec: a?.s ?? 0, pages: a?.p.length ?? 0, total: a?.t ?? 0, quiz, at: Math.max(a?.at ?? 0, quiz?.at ?? 0) };
      })
      .sort((x, y) => order[x.state ?? "none"] - order[y.state ?? "none"] || y.sec - x.sec || displayName(x.st.username).localeCompare(displayName(y.st.username)));
  };

  /** Per student, the last 30 days: notes read, opened, minutes, quick checks. Least reading first. */
  const lately = useMemo(() => {
    const since = nowMs - LATELY_DAYS * 864e5;
    return students
      .map((st) => {
        const notes = data?.[st.id]?.notes ?? {};
        const quizzes = Object.values(profiles[st.id]?.noteQuiz ?? {}).filter((q) => q.at >= since);
        let read = 0;
        let opened = 0;
        let sec = 0;
        let last = 0;
        const ids = new Set([...Object.keys(notes), ...Object.keys(profiles[st.id]?.noteQuiz ?? {})]);
        for (const id of ids) {
          const a = notes[id];
          const q = profiles[st.id]?.noteQuiz?.[id];
          const at = Math.max(a?.at ?? 0, q?.at ?? 0);
          last = Math.max(last, at);
          if (at < since) continue;
          const state = readState(a, q);
          if (state === "read") read++;
          else if (state === "opened") opened++;
          sec += a?.s ?? 0;
        }
        const quizAvg = quizzes.length ? Math.round((quizzes.reduce((n, q) => n + q.s / Math.max(1, q.n), 0) / quizzes.length) * 100) : null;
        return { st, read, opened, sec, quizzes: quizzes.length, quizAvg, last };
      })
      .sort((a, b) => a.read - b.read || a.sec - b.sec || displayName(a.st.username).localeCompare(displayName(b.st.username)));
  }, [students, data, profiles, nowMs]);

  return { ready: !!data, error, rowsFor, lately, nowMs, hasAudience: (id: string) => (audience.get(id)?.length ?? 0) > 0 };
}

const ago = (ms: number, nowMs: number) => {
  if (!ms) return "never";
  const d = Math.floor((nowMs - ms) / 864e5);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

/** "Read by 5 of 12": the button on each note's row. */
export function ReadersButton({ rows, ready, onOpen }: { rows: ReaderRow[]; ready: boolean; onOpen: () => void }) {
  if (!rows.length) return null;
  const read = rows.filter((r) => r.state === "read").length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex h-10 items-center rounded-full px-3 text-sm font-semibold tabular-nums text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink max-md:h-11 max-md:px-2.5"
    >
      {ready ? `Read by ${read} of ${rows.length}` : "Readers"}
    </button>
  );
}

/** Who read this note, who only opened it, who never did. */
export function ReadersModal({ note, rows, ready, nowMs, onClose }: { note: Note | null; rows: ReaderRow[]; ready: boolean; nowMs: number; onClose: () => void }) {
  const groups: Array<{ title: string; rows: ReaderRow[] }> = [
    { title: "Read it", rows: rows.filter((r) => r.state === "read") },
    { title: "Opened only", rows: rows.filter((r) => r.state === "opened") },
    { title: "Not opened", rows: rows.filter((r) => !r.state) },
  ];
  return (
    <Modal
      open={!!note}
      onClose={onClose}
      title={note?.title ?? ""}
      description={ready ? `${groups[0].rows.length} of ${rows.length} ${rows.length === 1 ? "student has" : "students have"} read it.` : "Loading who read it…"}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
    >
      <div className="space-y-5">
        {groups.map((g) =>
          g.rows.length ? (
            <section key={g.title}>
              <h3 className="mb-1 text-sm font-semibold text-ink-3">
                {g.title} <span className="tabular-nums">({g.rows.length})</span>
              </h3>
              <ul className="divide-y divide-hairline">
                {g.rows.map((r) => (
                  <li key={r.st.id} className="flex items-baseline justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-base font-semibold text-ink">{displayName(r.st.username)}</span>
                    <span className="shrink-0 text-right text-sm tabular-nums text-ink-3">
                      {r.state
                        ? [
                            r.total ? `${r.pages} of ${r.total} pages` : null,
                            r.sec ? minutesLabel(r.sec) : null,
                            r.quiz ? <span key="q" className={cn("font-semibold", r.quiz.s / r.quiz.n >= 0.6 ? "text-ink-2" : "text-warning")}>quick check {r.quiz.s} of {r.quiz.n}</span> : null,
                            ago(r.at, nowMs),
                          ]
                            .filter(Boolean)
                            .flatMap((x, i) => (i ? [", ", x] : [x]))
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
      </div>
    </Modal>
  );
}

/** For the whole class: who has read notes in the last 30 days, least first. */
export function ReadingSummary({ lately, ready, error, nowMs }: { lately: ReturnType<typeof useNotesReading>["lately"]; ready: boolean; error: boolean; nowMs: number }) {
  const [all, setAll] = useState(false);
  if (!lately.length) return null;
  const none = lately.filter((r) => r.read === 0 && r.opened === 0);
  const shown = all ? lately : lately.slice(0, 8);
  return (
    <Card className="mb-5 p-5 sm:p-6">
      <h2 className={panelTitle}>Who&apos;s reading</h2>
      <p className="mt-1 text-base text-ink-2">
        {!ready
          ? error
            ? "Couldn't load reading right now. Open this page again in a minute."
            : "Loading…"
          : none.length
            ? `${none.length} of ${lately.length} students haven't opened a note in the last ${LATELY_DAYS} days.`
            : `Every student has opened a note in the last ${LATELY_DAYS} days.`}
      </p>
      {ready && (
        <>
          <ul className="mt-3 divide-y divide-hairline">
            {shown.map((r) => (
              <li key={r.st.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
                <span className="min-w-0 truncate text-base font-semibold text-ink">{displayName(r.st.username)}</span>
                <span className="text-sm tabular-nums text-ink-3">
                  {r.read || r.opened ? (
                    <>
                      <span className="font-semibold text-ink-2">{r.read} read</span>
                      {r.opened ? `, ${r.opened} opened only` : ""}
                      {r.sec ? `, ${minutesLabel(r.sec)}` : ""}
                      {r.quizzes ? `, quick checks ${r.quizAvg}%` : ""}
                    </>
                  ) : (
                    <span className="font-semibold text-warning">Nothing opened{r.last ? `, last read ${ago(r.last, nowMs)}` : ""}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {lately.length > 8 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-11 text-sm font-semibold text-ink-2 underline">
              {all ? "Show fewer" : `Show all ${lately.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
