"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import { REVISION, chapterAt, chapterInfo, chaptersOf, nextChapter, type ChaptersFile } from "@/lib/class-chapters";
import type { NoteBook } from "@/lib/notes-catalog";

/** A plain text action beside a sentence. */
const quiet = "inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-ink-3/60 underline-offset-4 transition-colors hover:decoration-ink disabled:opacity-50";

export type StripClass = { id: string; label: string; book: NoteBook; /** Taught today: shown first, the rest fold away. */ today?: boolean };

/**
 * "Chapters": one line per class (level and subject) with the chapter it is
 * on today. Each class keeps its chapter until it moves: switching the next
 * chapter's notes on moves it by itself, or one tap on "Next chapter" here.
 */
export function ChapterStrip({
  classes,
  file,
  today,
  onNext,
  onChange,
}: {
  classes: StripClass[];
  file: ChaptersFile | null;
  today: string;
  onNext: (c: StripClass, ch: string, was: string | null) => void;
  onChange: (c: StripClass) => void;
}) {
  const [all, setAll] = useState(false);
  if (!classes.length || !file) return null;
  // Today's classes first; the rest behind one tap (all of them on a day with no class).
  const todays = classes.filter((c) => c.today);
  const shown = all || !todays.length ? classes : todays;
  return (
    <section className="mt-9" aria-labelledby="chapters-title">
      <h2 id="chapters-title" className="text-base font-semibold text-ink">Chapters</h2>
      <p className="mt-0.5 max-w-[65ch] text-sm text-ink-3">Each recording takes its class&apos;s chapter. Switching the next chapter&apos;s notes on moves it by itself.</p>
      <ul className="mt-2">
        {shown.map((c) => {
          const now = chapterAt(file, c.book.key, today);
          const info = chapterInfo(c.book, now);
          const next = nextChapter(c.book, now);
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-0 py-1.5 sm:flex-nowrap">
              <span className="w-56 shrink-0 text-base font-semibold text-ink max-sm:w-full">{c.label}</span>
              <button
                type="button"
                onClick={() => onChange(c)}
                className="min-h-11 min-w-0 flex-1 rounded-md text-left text-base text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
                aria-label={info ? `${c.label} is on ${info.num} ${info.name}. Change it` : `Set the chapter for ${c.label}`}
              >
                {info ? (
                  <>
                    <span className="mr-2 tabular-nums text-ink-3">{info.num}</span>
                    {info.name}
                  </>
                ) : (
                  <span className="text-ink-3">Not set yet</span>
                )}
              </button>
              {info ? (
                next && (
                  <button type="button" className={cn(quiet, "shrink-0")} onClick={() => onNext(c, next.num, now)} title={`Moves to ${next.num} ${next.name}`} aria-label={`Next chapter for ${c.label}: ${next.num} ${next.name}`}>
                    Next chapter
                  </button>
                )
              ) : (
                <button type="button" className={cn(quiet, "shrink-0")} onClick={() => onChange(c)}>
                  Set chapter
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {shown.length < classes.length && (
        <button type="button" className={quiet} onClick={() => setAll(true)}>
          All {classes.length} classes
        </button>
      )}
    </section>
  );
}

/**
 * Pick a chapter: the book's chapters under their units, the current one
 * marked and scrolled into view. "Revision or test" is offered for one class.
 */
export function ChapterPicker({
  open,
  onClose,
  title,
  description,
  book,
  current,
  revision,
  follow,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  book: NoteBook | null;
  current: string | null;
  /** Offer "Revision or test" (one class only). */
  revision?: boolean;
  /** This class was set on its own: offer going back to the classes around it. */
  follow?: () => void;
  onPick: (ch: string) => void;
}) {
  const here = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) requestAnimationFrame(() => here.current?.scrollIntoView({ block: "center" }));
  }, [open]);
  const all = book ? chaptersOf(book) : [];
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="md">
      <div className="-mx-2 max-h-[60dvh] overflow-y-auto px-2">
        {(revision || follow) && (
          <div className="mb-3 flex flex-wrap gap-2">
            {revision && (
              <Button size="sm" variant={current === REVISION ? "primary" : "secondary"} onClick={() => onPick(REVISION)}>
                Revision or test
              </Button>
            )}
            {follow && (
              <Button size="sm" variant="ghost" onClick={follow}>
                Same as the class before
              </Button>
            )}
          </div>
        )}
        <ul>
          {all.map((c, ci) => {
            const head = ci === 0 || all[ci - 1].unit !== c.unit;
            const on = c.num === current;
            return (
              <li key={c.num}>
                {head && <p className="label-quiet mt-4 text-ink-3">Unit {c.unit}: {c.unitName}</p>}
                <button
                  ref={on ? here : undefined}
                  type="button"
                  onClick={() => onPick(c.num)}
                  aria-current={on || undefined}
                  className={cn(
                    "flex min-h-11 w-full items-start gap-3 rounded-tile px-3 py-2 text-left text-base outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-brand",
                    on ? "bg-white/[0.06] font-semibold text-ink" : "text-ink-2",
                  )}
                >
                  <span className="w-14 shrink-0 tabular-nums text-ink-3">{c.num}</span>
                  <span className="min-w-0">{c.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}

/** After picking a chapter for an older class: only that class, or that class and the ones after it. */
export function ScopeAsk({ open, onClose, chapter, onPick }: { open: boolean; onClose: () => void; chapter: string; onPick: (fromHere: boolean) => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Which classes?"
      description={chapter}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => onPick(false)}>Just this class</Button>
          <Button onClick={() => onPick(true)}>This class and after</Button>
        </>
      }
    >
      <p className="text-sm text-ink-2">&quot;This class and after&quot; changes the classes after it too, up to the next chapter you set.</p>
    </Modal>
  );
}
