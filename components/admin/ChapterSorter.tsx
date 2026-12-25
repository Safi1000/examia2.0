"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, Modal, chipClass, segmentGroup, segmentItem } from "@/components/ui";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/cn";
import { REVISION, chapterAt, chapterInfo, chaptersOf, type ChapterInfo, type ChaptersFile } from "@/lib/class-chapters";
import type { ChapterAct } from "@/lib/class-chapters-client";
import { CHAPTER_SUGGESTIONS } from "@/lib/chapter-suggestions";
import type { NoteBook } from "@/lib/notes-catalog";

/**
 * Sort by chapter: one class (level and subject) at a time, its recordings in
 * date order under the chapter they belong to. Likely chapters are filled in
 * already, so most of the work is reading down the list and pressing Looks
 * right. Tapping a class changes its chapter, and the classes after it follow
 * up to the next chapter. Nothing is saved until Looks right.
 */

export type SortClass = { id: string; label: string; level: string; book: NoteBook; rows: Array<{ key: string; date: string; url: string }> };
type Line = { ch: string | null; /** Worth a look: nothing found for that day, or only a likely match. */ look: boolean; why: string };

const quiet = "inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-ink-3/60 underline-offset-4 transition-colors hover:decoration-ink disabled:opacity-50";
const dayOf = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Karachi" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The list as it stands: what Hamza saved, else the likely chapters, each class carrying on from the one before. */
export function firstLines(c: SortClass, file: ChaptersFile): Line[] {
  const sorted = !!file.ok?.[c.book.key];
  const tapped = (file.starts[c.book.key] ?? []).find((s) => s.by !== "notes")?.d;
  const likely = CHAPTER_SUGGESTIONS[c.book.key] ?? {};
  let now: string | null = null;
  return c.rows.map((r) => {
    const own = file.one[r.key];
    if (sorted) {
      if (own) return { ch: own, look: false, why: "" };
      now = chapterAt(file, c.book.key, r.date);
      return { ch: now, look: false, why: "" };
    }
    const s = likely[r.date];
    // Seen or heard in that very class. A chapter tapped weeks ago carries on by itself, so it never hides this.
    const seen = s?.[0] && s[1] === 3 && (s[0] === REVISION || chapterInfo(c.book, s[0])) ? s[0] : null;
    if (own) return { ch: own, look: !!seen && seen !== own, why: seen && seen !== own ? `You set this. ${s[2]}` : "You set this" };
    if (tapped && r.date >= tapped) {
      const set = chapterAt(file, c.book.key, r.date);
      if ((file.starts[c.book.key] ?? []).some((x) => x.by !== "notes" && x.d === r.date)) {
        now = set;
        return { ch: set, look: !!seen && seen !== set, why: seen && seen !== set ? `You set this. ${s[2]}` : "You set this" };
      }
      if (!seen) {
        now = set;
        return { ch: set, look: !!s?.[0] && s[0] !== set, why: s?.[0] && s[0] !== set ? `Follows the chapter you set. ${s[2]}` : "Follows the chapter you set" };
      }
    }
    if (s?.[0] && (s[0] === REVISION || chapterInfo(c.book, s[0]))) {
      if (s[0] !== REVISION) now = s[0];
      return { ch: s[0], look: s[1] < 2, why: s[2] };
    }
    return { ch: now, look: true, why: s?.[2] || (now ? "Nothing found for this day, so it follows the class before" : "Nothing found for this day") };
  });
}

const draftKey = (book: string) => `ht_sort_${book}`;
/** Changes not saved yet stay in this browser, so closing the page loses nothing. */
function readDraft(c: SortClass): Line[] | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(c.book.key)) ?? "null") as { keys: string[]; lines: Line[] } | null;
    if (!d || d.keys.length !== c.rows.length || d.keys.some((k, i) => k !== c.rows[i].key)) return null;
    return d.lines;
  } catch {
    return null;
  }
}
function saveDraft(c: SortClass, lines: Line[] | null) {
  try {
    if (lines) localStorage.setItem(draftKey(c.book.key), JSON.stringify({ keys: c.rows.map((r) => r.key), lines }));
    else localStorage.removeItem(draftKey(c.book.key));
  } catch {}
}

export function ChapterSorter({ classes, file, act }: { classes: SortClass[]; file: ChaptersFile; act: (a: ChapterAct) => Promise<string | null> }) {
  const { toast } = useToast();
  const done = (c: SortClass) => !!file.ok?.[c.book.key];
  const [pick, setPick] = useState<string | null>(null);
  const at = classes.find((c) => c.id === pick) ?? classes.find((c) => !done(c)) ?? classes[0];
  const sortedCount = classes.filter(done).length;
  const [showBusy, setShowBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  if (!at) return <p className="text-base text-ink-2">No recordings yet. They appear here after each class.</p>;

  async function setShow(on: boolean) {
    setShowBusy(true);
    const err = await act({ action: "show", on });
    setShowBusy(false);
    toast(err ?? (on ? "Students can now see the sorted classes by chapter." : "Hidden from students again."), err ? "error" : "success");
  }

  return (
    <div ref={top} className="scroll-mt-24">
      <p className="text-base text-ink-2" role="status">
        {sortedCount === classes.length ? `All ${classes.length} classes are sorted.` : `${sortedCount} of ${classes.length} classes sorted.`}
        {sortedCount > 0 && (file.show ? " Students can see the sorted ones." : " Only you can see this for now.")}
      </p>
      {sortedCount > 0 && (
        <div className="mt-1">
          {file.show ? (
            <button type="button" className={quiet} disabled={showBusy} onClick={() => void setShow(false)}>Hide chapters from students</button>
          ) : (
            <Button className="mt-2" variant={sortedCount === classes.length ? "primary" : "secondary"} loading={showBusy} onClick={() => void setShow(true)}>
              Show {sortedCount === classes.length ? "chapters" : "the sorted ones"} to students
            </Button>
          )}
        </div>
      )}

      <div role="group" aria-label="Class" className="mt-6 space-y-4 sm:space-y-2">
        {[...new Set(classes.map((c) => c.level))].map((level) => (
          <div key={level} className="flex flex-wrap items-center gap-2">
            <span className="w-full text-sm text-ink-3 sm:w-32">{level}</span>
            {classes.filter((c) => c.level === level).map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === at.id} aria-label={`${c.label}${done(c) ? ", sorted" : ""}`} onClick={() => setPick(c.id)} className={cn(chipClass(c.id === at.id), "gap-1.5")}>
                {done(c) && <Icon.Check className="h-3.5 w-3.5 text-success" />}
                {c.book.subject}
              </button>
            ))}
          </div>
        ))}
      </div>

      <OneClass
        key={`${at.id}|${file.ok?.[at.book.key] ?? ""}`}
        c={at}
        file={file}
        onSave={async (lines) => {
          const err = await act({ action: "confirm", book: at.book.key, rows: at.rows.map((r, i) => ({ key: r.key, ch: lines[i].ch })) });
          if (err) return void toast(err, "error");
          saveDraft(at, null);
          const left = classes.filter((c) => c.id !== at.id && !done(c));
          toast(left.length ? `${at.label} is sorted. ${left.length} to go.` : `${at.label} is sorted. That was the last one.`, "success");
          setPick(left[0]?.id ?? at.id);
          top.current?.scrollIntoView({ block: "start" });
        }}
      />
    </div>
  );
}

function OneClass({ c, file, onSave }: { c: SortClass; file: ChaptersFile; onSave: (lines: Line[]) => Promise<void> }) {
  const { toast } = useToast();
  const start = useMemo(() => firstLines(c, file), [c, file]);
  const [mine, setMine] = useState<Line[] | null>(() => readDraft(c));
  const lines = mine && mine.length === c.rows.length ? mine : start;
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  const sorted = !!file.ok?.[c.book.key];
  const looks = lines.flatMap((l, i) => (l.look ? [i] : []));
  const seen = useRef(-1);

  function change(next: Line[], said: string) {
    const before = lines;
    setMine(next);
    saveDraft(c, next);
    toast(said, "success", {
      label: "Undo",
      onClick: () => {
        setMine(before);
        saveDraft(c, before);
      },
    });
  }

  /** From class i on: every class still on the same chapter follows, up to the next chapter. Or only class i. */
  function set(i: number, ch: string, only: boolean) {
    const was = lines[i].ch;
    const next = lines.slice();
    let n = 0;
    for (let j = i; j < next.length; j++) {
      if (j > i && (only || ch === REVISION || was === REVISION)) break;
      if (j > i && next[j].ch === REVISION) continue;
      if (j > i && next[j].ch !== was) break;
      next[j] = { ch, look: false, why: "You set this" };
      n++;
    }
    const name = ch === REVISION ? "revision or a test" : ch;
    change(next, n === 1 ? `${dayOf(c.rows[i].date)} is ${ch === REVISION ? name : `on ${name}`}.` : `${n} classes from ${dayOf(c.rows[i].date)} are on ${name}.`);
  }

  function nextLook() {
    const i = looks.find((x) => x > seen.current) ?? looks[0];
    if (i === undefined) return;
    seen.current = i;
    rowRefs.current[i]?.scrollIntoView({ block: "center", behavior: "smooth" });
    rowRefs.current[i]?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }

  // Runs of classes on one chapter; a revision class sits inside the run around it.
  const groups: Array<{ ch: string | null; at: number[] }> = [];
  lines.forEach((l, i) => {
    const last = groups[groups.length - 1];
    if (last && (l.ch === REVISION || l.ch === last.ch)) last.at.push(i);
    else groups.push({ ch: l.ch === REVISION ? null : l.ch, at: [i] });
  });

  return (
    <section className="mt-8" aria-labelledby="sort-class">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 id="sort-class" className="text-xl font-bold tracking-tight text-ink">{c.label}</h2>
        {looks.length > 0 && (
          <button type="button" className={quiet} onClick={nextLook}>
            {looks.length === 1 ? "1 class needs a look" : `${looks.length} classes need a look`}
          </button>
        )}
      </div>
      <p className="mt-1 max-w-[62ch] text-base text-ink-2">
        {plural(c.rows.length, "class", "classes")}, oldest first. Tap one to change its chapter; the classes after it follow, up to the next chapter.
      </p>

      <div className="mt-6 space-y-8">
        {groups.map((g) => {
          const info = chapterInfo(c.book, g.ch);
          return (
            <div key={`${g.ch}|${c.rows[g.at[0]].key}`}>
              <h3 className="text-base font-semibold text-ink">
                {info ? (
                  <>
                    <span className="mr-2 tabular-nums text-ink-3">{info.num}</span>
                    {info.name}
                  </>
                ) : (
                  "No chapter yet"
                )}
              </h3>
              <ul className="mt-1">
                {g.at.map((i) => {
                  const r = c.rows[i];
                  const l = lines[i];
                  return (
                    <li key={r.key} ref={(el) => void (rowRefs.current[i] = el)} className="-mx-3 flex items-center gap-1 rounded-tile px-3 transition-colors duration-150 hover:bg-white/[0.03]">
                      <button
                        type="button"
                        onClick={() => setOpen(i)}
                        aria-label={`${dayOf(r.date)}${info ? `, ${info.num} ${info.name}` : ", no chapter yet"}. Change the chapter`}
                        className="group flex min-h-11 min-w-0 flex-1 items-center gap-x-4 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-brand max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:py-2"
                      >
                        <span className="flex w-32 shrink-0 items-center gap-2 text-base tabular-nums text-ink">
                          {dayOf(r.date)}
                          {l.look && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-warning" />}
                          {l.look && <span className="sr-only">Needs a look. </span>}
                        </span>
                        <span className="min-w-0 text-sm text-ink-3 sm:flex-1 sm:truncate">
                          {l.ch === REVISION && <span className="text-ink-2">Revision or test. </span>}
                          {l.why}
                        </span>
                        <span className="hidden text-sm font-semibold text-ink-3 group-hover:text-ink sm:inline">Change</span>
                      </button>
                      <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold text-ink-3 hover:text-ink" aria-label={`Watch the class from ${dayOf(r.date)} in a new tab`}>
                        Watch
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-[var(--app-dock,0px)] z-10 -mx-5 mt-8 flex flex-wrap items-center gap-x-5 gap-y-1 bg-bg/90 px-5 py-4 backdrop-blur max-md:bottom-[calc(5.5rem+env(safe-area-inset-bottom))] max-md:py-3 sm:-mx-8 sm:px-8">
        <Button
          loading={busy}
          disabled={sorted && !mine}
          onClick={async () => {
            setBusy(true);
            await onSave(lines);
            setBusy(false);
          }}
        >
          {sorted ? (mine ? "Save changes" : "Sorted") : "Looks right"}
        </Button>
        {mine && (
          <button
            type="button"
            className={quiet}
            onClick={() => {
              setMine(null);
              saveDraft(c, null);
            }}
          >
            Start this class again
          </button>
        )}
        <span className="text-sm text-ink-3 max-sm:hidden">{sorted && !mine ? "New classes stay on the last chapter until you move them on." : "Nothing is saved until you press the button."}</span>
      </div>

      <PickChapter c={c} lines={lines} i={open} onClose={() => setOpen(null)} onPick={(ch, only) => {
        const i = open;
        setOpen(null);
        if (i !== null) set(i, ch, only);
      }} />
    </section>
  );
}

/** One class's chapter: the likely answers first, then the whole syllabus in teaching order. */
function PickChapter({ c, lines, i, onClose, onPick }: { c: SortClass; lines: Line[]; i: number | null; onClose: () => void; onPick: (ch: string, only: boolean) => void }) {
  const [only, setOnly] = useState(false);
  useEffect(() => {
    if (i === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOnly(false);
  }, [i]);
  const all = chaptersOf(c.book);
  const now = i === null ? null : lines[i].ch;
  const before = i === null ? null : (lines.slice(0, i).findLast((l) => l.ch && l.ch !== REVISION)?.ch ?? null);
  const after = i === null ? null : (lines.slice(i + 1).find((l) => l.ch && l.ch !== REVISION && l.ch !== now)?.ch ?? null);
  const following = (ch: string | null) => {
    const x = chapterInfo(c.book, ch);
    return x ? (all[x.i + 1]?.num ?? null) : null;
  };
  // Up to three quick answers, never the one it already has, never the same one twice.
  const quick = [
    { ch: before, say: "Same as the class before" },
    { ch: after, say: "Same as the next chapter below" },
    { ch: following(now ?? before), say: "Next in the syllabus" },
  ].filter((q, k, list) => q.ch && q.ch !== now && list.findIndex((x) => x.ch === q.ch) === k) as Array<{ ch: string; say: string }>;
  const row = (x: ChapterInfo, say?: string) => (
    <button
      type="button"
      onClick={() => onPick(x.num, only)}
      aria-current={(!say && x.num === now) || undefined}
      className={cn(
        "flex min-h-11 w-full items-start gap-3 rounded-tile px-3 py-2 text-left text-base outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-brand",
        !say && x.num === now ? "bg-white/[0.06] font-semibold text-ink" : "text-ink-2",
      )}
    >
      <span className="w-14 shrink-0 tabular-nums text-ink-3">{x.num}</span>
      <span className="min-w-0">
        {x.name}
        {say && <span className="block text-sm font-normal text-ink-3">{say}</span>}
      </span>
    </button>
  );
  return (
    <Modal open={i !== null} onClose={onClose} title={i === null ? "Chapter" : `${c.label}, ${dayOf(c.rows[i].date)}`} size="md">
      <div role="group" aria-label="Which classes" className={cn(segmentGroup, "mb-3")}>
        <button type="button" aria-pressed={!only} className={segmentItem(!only)} onClick={() => setOnly(false)}>From this class on</button>
        <button type="button" aria-pressed={only} className={segmentItem(only)} onClick={() => setOnly(true)}>Just this class</button>
      </div>
      <div className="-mx-2 max-h-[58dvh] overflow-y-auto px-2">
        <ul className="mb-2">
          {quick.map((q) => {
            const x = chapterInfo(c.book, q.ch);
            return x && <li key={q.ch}>{row(x, q.say)}</li>;
          })}
          <li>
            <button type="button" onClick={() => onPick(REVISION, true)} className={cn("flex min-h-11 w-full items-center gap-3 rounded-tile px-3 py-2 text-left text-base outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-brand", now === REVISION ? "bg-white/[0.06] font-semibold text-ink" : "text-ink-2")}>
              <span className="w-14 shrink-0" />
              Revision or test
            </button>
          </li>
        </ul>
        <p className="mt-4 px-3 text-sm font-semibold text-ink">Every chapter</p>
        <ul>
          {all.map((x, k) => (
            <li key={x.num}>
              {(k === 0 || all[k - 1].unit !== x.unit) && <p className="mt-4 px-3 text-sm text-ink-3">Unit {x.unit}: {x.unitName}</p>}
              {row(x)}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
