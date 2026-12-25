"use client";

import { useId, useState } from "react";
import { NOTE_MAX, saveTeacherNote, useTeacherNotes } from "@/lib/teacher-notes";
import { Button, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { panelTitle } from "@/components/admin/surface";

export const NOTE_LABEL = "Private note (only you see this)";

const savedAt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });

// Words typed but not saved yet, kept on this device for this tab, so leaving the page never loses them.
const draftKey = (studentId: string) => `note-draft-${studentId}`;
function keptDraft(studentId: string): string | null {
  try {
    return typeof window === "undefined" ? null : sessionStorage.getItem(draftKey(studentId));
  } catch {
    return null;
  }
}
function keepDraft(studentId: string, text: string | null) {
  try {
    if (text === null) sessionStorage.removeItem(draftKey(studentId));
    else sessionStorage.setItem(draftKey(studentId), text);
  } catch {}
}

/**
 * The small note editor: a box, Save and Cancel. `onDone` runs after a save
 * or a cancel (Today closes the editor then). The draft starts from the saved
 * note, or from words typed earlier and not saved yet.
 */
export function NoteEditor({ studentId, onDone, autoFocus }: { studentId: string; onDone?: (saved: boolean) => void; autoFocus?: boolean }) {
  const { notes } = useTeacherNotes();
  const saved = notes[studentId]?.text ?? "";
  const [draft, setDraft] = useState(() => keptDraft(studentId) ?? saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const id = useId();
  const changed = draft.trim() !== saved;

  async function save() {
    if (busy || !changed) return;
    setBusy(true);
    setError(null);
    const r = await saveTeacherNote(studentId, draft);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    keepDraft(studentId, null);
    setDraft(draft.trim());
    setJustSaved(true);
    onDone?.(true);
  }

  function cancel() {
    keepDraft(studentId, null);
    onDone?.(false);
  }

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {NOTE_LABEL}
      </label>
      <textarea
        id={id}
        value={draft}
        maxLength={NOTE_MAX}
        rows={3}
        autoFocus={autoFocus}
        placeholder="Anything to remember about this student"
        onChange={(e) => {
          setDraft(e.target.value);
          keepDraft(studentId, e.target.value.trim() === saved ? null : e.target.value);
          setJustSaved(false);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
          // Only puts the box away: the words are still there when it is opened again.
          if (e.key === "Escape" && onDone) {
            e.preventDefault();
            onDone(false);
          }
        }}
        className="w-full resize-y rounded-field border border-field bg-surface px-3.5 py-3 text-base leading-relaxed text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" loading={busy} disabled={!changed || busy} onClick={() => void save()}>
          Save
        </Button>
        {onDone && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        )}
        <span className={cn("text-sm tabular-nums", error ? "font-semibold text-error" : "text-ink-3")} role="status" aria-live="polite">
          {error ?? (justSaved && !changed ? "Saved" : `${draft.length}/${NOTE_MAX}`)}
        </span>
      </div>
    </div>
  );
}

/** The roster page's card: the note on show, with Edit (or Add) opening the editor in place. */
export function StudentNoteCard({ studentId }: { studentId: string }) {
  const { notes, loaded, error } = useTeacherNotes();
  const note = notes[studentId];
  // Left with words not saved: the editor is open again with them (the keyboard waits for a tap).
  const [editing, setEditing] = useState(() => (keptDraft(studentId) !== null ? "kept" : null) as "kept" | "tapped" | null);
  return (
    <Card className="mt-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={panelTitle}>{NOTE_LABEL}</h2>
        {note && !editing && <span className="text-sm tabular-nums text-ink-3">Saved {savedAt(note.updatedAt)}</span>}
      </div>
      {editing && loaded && !error ? (
        <div className="mt-3">
          <NoteEditor studentId={studentId} onDone={() => setEditing(null)} autoFocus={editing === "tapped"} />
        </div>
      ) : !loaded ? (
        <p className="mt-2 text-sm text-ink-3">Loading…</p>
      ) : (
        <>
          {error && <p className="mt-2 text-sm text-error">Couldn&apos;t load your notes. Reload the page to try again.</p>}
          {note ? (
            <p className="mt-2 whitespace-pre-wrap break-words text-base leading-relaxed text-ink-2">{note.text}</p>
          ) : (
            !error && <p className="mt-2 text-base text-ink-3">No note yet.</p>
          )}
          {!error && (
            <Button size="sm" variant="ghost" className="-ml-3 mt-2" onClick={() => setEditing("tapped")}>
              {note ? "Edit note" : "Add a note"}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

/** The quick look's note on the tablet: one line, and a tap opens the editor in its place. */
export function StudentNoteLine({ studentId }: { studentId: string }) {
  const { notes, loaded, error } = useTeacherNotes();
  const note = notes[studentId];
  const [editing, setEditing] = useState(() => (keptDraft(studentId) !== null ? "kept" : null) as "kept" | "tapped" | null);
  if (editing && loaded) return <NoteEditor studentId={studentId} onDone={() => setEditing(null)} autoFocus={editing === "tapped"} />;
  return (
    <button
      type="button"
      onClick={() => setEditing("tapped")}
      disabled={!loaded || !!error}
      aria-label={note ? `Edit your private note: ${note.text}` : "Add a private note"}
      className="-my-2 flex min-h-11 w-full items-center gap-3 rounded-field text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <span className="shrink-0 text-ink-3">Private note</span>
      <span className={cn("min-w-0 flex-1 truncate", error ? "text-error" : "text-ink")}>{error ? "Couldn't load your notes." : loaded ? note?.text : "Loading…"}</span>
      {loaded && !error && <span className="shrink-0 font-semibold text-ink-2">{note ? "Edit" : "Add"}</span>}
    </button>
  );
}
