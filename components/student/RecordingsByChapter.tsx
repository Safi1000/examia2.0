"use client";

import { useState } from "react";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { waTextLink } from "@/lib/landing";
import { REVISION, chapterLine, type ChapterLabel } from "@/lib/class-chapters";

/** One recording as this view needs it. `closesAt` 0 = closed (only Hamza can open it). */
export interface ChapterRec {
  key: string;
  date: string;
  url: string;
  subject: string;
  level: string;
  pair: string;
  closesAt: number;
  chapter: { label: ChapterLabel; n: number } | null;
}

const longDay = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const NOT_SORTED = "none";

/**
 * Recordings chapter by chapter, newest chapter first, under their unit. The
 * chapter being taught now is open; the rest open on a tap. Inside: Class 1,
 * Class 2… in order. Closed classes stay listed, quietly, with one "Ask me to
 * open" per chapter, so a student who missed the start knows what exists.
 */
export function RecordingsByChapter({
  items,
  watched,
  nextUp,
  twoLevels,
  onWatch,
}: {
  items: ChapterRec[];
  watched: Set<string>;
  nextUp?: string;
  twoLevels: boolean;
  onWatch: (e: React.MouseEvent, r: ChapterRec) => void;
}) {
  // Chapters: one group per level and chapter.
  type Group = { id: string; label: ChapterLabel | null; level: string; subject: string; rows: ChapterRec[]; newest: string };
  const groups = new Map<string, Group>();
  for (const r of items) {
    const ch = r.chapter?.label.ch ?? NOT_SORTED;
    const id = `${r.pair}|${ch}`;
    const g = groups.get(id) ?? { id, label: r.chapter?.label ?? null, level: r.level, subject: r.subject, rows: [], newest: "" };
    g.rows.push(r);
    if (r.date > g.newest) g.newest = r.date;
    groups.set(id, g);
  }
  // Newest chapter first (book order, so a revision class never jumps a chapter to the top); revision and unsorted last.
  const rank = (g: Group) => (!g.label ? -2 : g.label.ch === REVISION ? -1 : g.label.i);
  const list = [...groups.values()].sort((a, b) => (a.level !== b.level ? a.level.localeCompare(b.level) : rank(b) - rank(a) || (a.newest < b.newest ? 1 : -1)));
  for (const g of list) g.rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key.localeCompare(b.key)));

  // The chapter being taught now starts open.
  const current = list.find((g) => g.label && g.label.ch !== REVISION)?.id ?? list[0]?.id;
  const [open, setOpen] = useState<Set<string> | null>(null);
  const isOpen = (id: string) => (open ? open.has(id) : id === current);
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev ?? (current ? [current] : []));
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!list.length) return <p className="mt-6 text-base text-ink-2">Each class recording appears here after class.</p>;

  const unitKey = (g: Group) => (g.label && g.label.ch !== REVISION ? `${g.level}|${g.label.unit}` : `${g.level}|${g.label ? "rev" : "none"}`);
  return (
    <div className="mt-2">
      {list.map((g, gi) => {
        const showUnit = gi === 0 || unitKey(list[gi - 1]) !== unitKey(g);
        const on = isOpen(g.id);
        const closed = g.rows.filter((r) => !r.closesAt);
        const title = g.label ? g.label.name : "Not sorted yet";
        const ask = waTextLink(
          `Hi, could you open the ${g.subject}${twoLevels ? ` (${g.level})` : ""} recordings for ${g.label ? chapterLine(g.label) : "my older classes"}? I'd like to watch them.`,
        );
        return (
          <div key={g.id}>
            {showUnit && (
              <div className="mt-7">
                {g.label && g.label.ch !== REVISION ? (
                  <>
                    <p className="label-quiet text-ink-3">
                      {twoLevels ? `${g.level}, ` : ""}Unit {g.label.unit}
                    </p>
                    <p className="text-lg font-extrabold leading-snug tracking-tight text-ink">{g.label.unitName}</p>
                  </>
                ) : twoLevels ? (
                  <p className="label-quiet text-ink-3">{g.level}</p>
                ) : null}
              </div>
            )}
            <button
              type="button"
              aria-expanded={on}
              onClick={() => toggle(g.id)}
              className="row-link -mx-3 mt-1 flex min-h-12 w-[calc(100%+1.5rem)] items-start gap-3 rounded-tile px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span className="w-10 shrink-0 pt-0.5 text-sm text-ink-3 tabular-nums">{g.label && g.label.ch !== REVISION ? g.label.ch : ""}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold leading-snug text-ink">{title}</span>
                <span className="block text-sm text-ink-3">
                  {g.rows.length === 1 ? "1 class" : `${g.rows.length} classes`}
                </span>
              </span>
              <Icon.ChevronRight className={cn("mt-1 h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200", on && "rotate-90")} />
            </button>
            {on && (
              <ul className="pb-2 pl-[3.25rem]">
                {g.rows.map((r, i) => {
                  const seen = watched.has(r.key);
                  const name = g.label ? `Class ${r.chapter?.n ?? i + 1}` : r.subject;
                  const inner = (
                    <>
                      <span className="min-w-0">
                        <span className={cn("block text-[0.95rem] font-medium", r.closesAt ? "text-ink" : "text-ink-3")}>{name}</span>
                        <span className="block text-sm text-ink-3">{longDay(r.date)}</span>
                      </span>
                      {!r.closesAt ? (
                        <span className="shrink-0 text-sm text-ink-3">Closed</span>
                      ) : seen ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-3">
                          <Icon.Check className="h-4 w-4" /> Opened
                        </span>
                      ) : r.key === nextUp ? (
                        <span className={buttonClasses({ size: "sm" })}>Watch</span>
                      ) : (
                        <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
                      )}
                    </>
                  );
                  return (
                    <li key={r.key}>
                      {r.closesAt ? (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => onWatch(e, r)}
                          className="row-link -mx-3 flex min-h-11 items-center justify-between gap-4 rounded-tile px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          {inner}
                        </a>
                      ) : (
                        <div className="flex min-h-11 items-center justify-between gap-4 py-1.5">{inner}</div>
                      )}
                    </li>
                  );
                })}
                {closed.length > 0 && (
                  <li>
                    <a
                      href={ask}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 underline decoration-ink-3/50 underline-offset-4 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      Ask me to open {closed.length === 1 ? "it" : "them"}
                    </a>
                  </li>
                )}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
