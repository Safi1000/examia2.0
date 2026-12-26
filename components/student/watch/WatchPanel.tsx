"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icons";
import { buttonClasses } from "@/components/ui/Button";
import { clock } from "@/lib/watch-place";
import { readMoments, writeMoments, type Moment } from "@/lib/moments";
import { ChatIcon, NoteIcon } from "./icons";
import type { Part } from "./Timeline";

/** The student's own notes on this class, kept on this device. */
export function useMoments(studentId: string, recKey: string) {
  const [list, setList] = useState<Moment[]>(() => readMoments(studentId, recKey));
  const [kept, setKept] = useState(true);
  const set = (next: Moment[]) => {
    const sorted = [...next].sort((a, b) => a.s - b.s);
    setList(sorted);
    setKept(writeMoments(studentId, recKey, sorted));
  };
  return { list, set, kept };
}

const quiet = "inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-2 outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand rounded-lg";

/**
 * Beside the video (under it on a phone): the parts of the class, the
 * student's own notes, and a way to ask. Tapping a time moves the video.
 */
export function WatchPanel({
  t,
  parts,
  notes,
  onNotes,
  kept,
  onSeek,
  writing,
  draft: text,
  onDraft: setText,
  onWriting,
  ask,
  chapter,
  others,
}: {
  t: number;
  parts: Part[];
  notes: Moment[];
  onNotes: (next: Moment[]) => void;
  kept: boolean;
  onSeek: (s: number) => void;
  /** The second the note being written belongs to, or null. */
  writing: number | null;
  /** What has been typed so far, kept by the player so turning the phone never loses it. */
  draft: string;
  onDraft: (text: string) => void;
  /** Start (true) or finish writing a note. The player pauses in between. */
  onWriting: (on: boolean) => void;
  /** WhatsApp link to ask about this second of the class. */
  ask: string;
  chapter?: { href: string; name: string };
  /** The classes either side of this one in the same course. */
  others: Array<{ name: string; label: string; open: () => void }>;
}) {
  const [gone, setGone] = useState<Moment | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const now = parts.findLastIndex((p) => p.s <= t + 0.5);
  useEffect(() => {
    if (writing !== null) field.current?.focus();
  }, [writing]);
  const save = () => {
    const words = text.trim();
    if (writing === null) return;
    if (words) {
      const s = Math.floor(writing);
      const same = notes.find((n) => n.s === s);
      onNotes(same ? notes.map((n) => (n === same ? { s, text: `${n.text}\n${words}` } : n)) : [...notes, { s, text: words }]);
      setGone(null);
    }
    setText("");
    onWriting(false);
  };
  const time = "w-14 shrink-0 pt-px text-sm font-semibold tabular-nums";
  const row = "row-link flex min-h-11 w-full items-start gap-2 rounded-tile px-3 py-2.5 text-left text-[0.95rem] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-brand";
  return (
    <div className="space-y-7 pb-6">
      {parts.length > 0 && (
        <section aria-label="Parts of this class">
          <h3 className="px-3 text-base font-bold tracking-tight text-ink">Parts of this class</h3>
          <ol className="mt-1">
            {parts.map((p, i) => (
              <li key={p.s}>
                <button type="button" className={cn(row, i === now && "bg-surface-2")} aria-current={i === now ? "true" : undefined} onClick={() => onSeek(p.s)}>
                  <span className={cn(time, i === now ? "text-brand" : "text-ink-3")}>{clock(p.s)}</span>
                  <span className={cn("min-w-0 flex-1", i === now ? "font-semibold text-ink" : "text-ink-2")}>{p.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-label="My notes">
        <h3 className="px-3 text-base font-bold tracking-tight text-ink">My notes</h3>
        {writing === null ? (
          <button type="button" className={cn(quiet, "px-3")} onClick={() => onWriting(true)}>
            <NoteIcon className="h-4 w-4" />
            <span className="tabular-nums">Add a note at {clock(t)}</span>
          </button>
        ) : (
          <form
            className="mt-2 px-3"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="block text-sm text-ink-2">
              Note at <span className="tabular-nums">{clock(writing)}</span>
              <textarea
                ref={field}
                value={text}
                rows={3}
                maxLength={300}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    save();
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setText("");
                    onWriting(false);
                  }
                }}
                placeholder="What do you want to remember?"
                className="mt-2 block w-full resize-none rounded-field bg-surface-2 px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-brand"
              />
            </label>
            <div className="mt-2 flex gap-2">
              <button type="submit" className={buttonClasses({ variant: "secondary", size: "sm" })}>
                Save note
              </button>
              <button
                type="button"
                className={buttonClasses({ variant: "ghost", size: "sm" })}
                onClick={() => {
                  setText("");
                  onWriting(false);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
        {notes.length > 0 && (
          <ul className="mt-1">
            {notes.map((n) => (
              <li key={n.s} className="group/note flex items-start">
                <button type="button" className={cn(row, "min-w-0 flex-1")} onClick={() => onSeek(n.s)}>
                  <span className={cn(time, "text-ink-3")}>{clock(n.s)}</span>
                  <span className="min-w-0 flex-1 whitespace-pre-line text-ink [overflow-wrap:anywhere]">{n.text}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove the note at ${clock(n.s)}`}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-3 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
                  onClick={() => {
                    setGone(n);
                    onNotes(notes.filter((x) => x !== n));
                  }}
                >
                  <Icon.Close className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="px-3 text-sm text-ink-3">
          {gone ? (
            <>
              Note removed.{" "}
              <button
                type="button"
                className="min-h-11 font-semibold text-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                onClick={() => {
                  onNotes([...notes, gone]);
                  setGone(null);
                }}
              >
                Put it back
              </button>
            </>
          ) : !kept ? (
            "This browser isn't keeping notes, so copy them before you leave."
          ) : null}
        </p>
      </section>

      <section aria-label="More help" className="flex flex-col items-start px-3">
        <a href={ask} target="_blank" rel="noreferrer" className={quiet}>
          <ChatIcon className="h-4 w-4" /> Stuck here? Ask me
        </a>
        {chapter && (
          <Link href={chapter.href} className={quiet}>
            <Icon.Doc className="h-4 w-4" /> Read the chapter notes
          </Link>
        )}
      </section>

      {others.length > 0 && (
        <section aria-label="More classes">
          <h3 className="px-3 text-base font-bold tracking-tight text-ink">More classes</h3>
          <ul className="mt-1">
            {others.map((o) => (
              <li key={o.name}>
                <button type="button" className={cn(row, "items-center justify-between gap-4")} onClick={o.open}>
                  <span className="min-w-0">
                    <span className="block text-sm text-ink-3">{o.name}</span>
                    <span className="block text-ink">{o.label}</span>
                  </span>
                  <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
