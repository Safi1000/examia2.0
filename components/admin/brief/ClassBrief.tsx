"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { addTopics, ENOUGH, pct } from "@/lib/mark-data";
import type { Kid } from "@/lib/class-brief";
import { useTeacherNotes } from "@/lib/teacher-notes";
import { Bars, Cols, Face, KidView, lastMark, tone } from "@/components/admin/brief/parts";

const grid = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 md:grid-cols-[minmax(0,1.5fr)_8.5rem_5rem_4.5rem_minmax(0,1fr)] tab:grid-cols-[minmax(0,1.7fr)_6.75rem_4.25rem_3.25rem_minmax(0,1fr)] tab:gap-x-4";
const count = (xs: boolean[]) => (xs.length ? `${xs.filter(Boolean).length} of ${xs.length}` : "None");

/** The whole class on one card: who to speak to first, each number with what it stands on. */
export function ClassBrief({ kids }: { kids: Kid[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [every, setEvery] = useState(false);
  const { notes } = useTeacherNotes();
  const speak = kids.filter((k) => k.speak), rest = kids.filter((k) => !k.speak);
  const first = speak.slice(0, 4), more = [...speak.slice(4), ...rest];
  if (!kids.length) return null;
  const row = (k: Kid) => {
    const hw = k.homework.map((h) => h.done), cl = k.classes.map((c) => c.here);
    return (
      <li key={k.id} className={cn("rounded-tile", open === k.id && "bg-black/20")}>
        <button type="button" aria-expanded={open === k.id} onClick={() => setOpen(open === k.id ? null : k.id)} className={cn(grid, "min-h-[52px] rounded-tile px-3 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.04]")}>
          <span className="flex min-w-0 items-center gap-3"><Face k={k} /><span className="min-w-0"><span className="block text-base font-semibold leading-tight text-ink">{k.name}</span>{k.speak && <span className="block text-ink-2">{k.speak}</span>}{k.hand?.note && <span className="block truncate text-ink-3">{k.hand.note.text}</span>}</span></span>
          <span className="flex items-center gap-2.5"><Cols t={k.tests} /><span className="font-semibold tabular-nums text-ink">{lastMark(k)}</span></span>
          <span className={cn("tabular-nums max-md:hidden", hw.includes(false) ? "font-semibold text-ink" : "text-ink-3")}>{count(hw)}</span>
          <span className={cn("tabular-nums max-md:hidden", cl.includes(false) ? "font-semibold text-ink" : "text-ink-3")}>{count(cl)}</span>
          <span className="flex min-w-0 items-baseline justify-between gap-2 max-md:hidden">{k.weak ? <><span className="truncate text-ink-2" title={k.weak.name}>{k.weak.name}</span><span className="font-semibold tabular-nums" style={{ color: tone(pct(k.weak)) }}>{pct(k.weak)}%</span></> : <span className="text-ink-3">Too few marks</span>}</span>
        </button>
        {open === k.id && <div className="px-3 pb-5 pt-3"><KidView k={k} own={notes[k.id]?.text} /></div>}
      </li>
    );
  };
  // Only what needs teaching again: a topic under 70% with enough marks behind it.
  const total = addTopics(kids.map((k) => k.topics)).filter((t) => t.of >= ENOUGH && pct(t) < 70);
  return (
    <div className="mt-1 w-full">
      <div className={cn(grid, "pb-1 text-sm text-ink-3 max-md:hidden")}><span>{first.length ? "Speak to" : "Nobody to speak to first"}</span><span>Last 3 tests</span><span>Homework</span><span>Classes</span><span>Weakest topic</span></div>
      <ul className="-mx-3">{first.map(row)}{every && more.map(row)}</ul>
      {more.length > 0 && <button type="button" aria-expanded={every} onClick={() => setEvery(!every)} className="min-h-11 text-sm font-semibold text-ink-2 hover:text-ink">{every ? "Show fewer" : "Show the whole class"}</button>}
      {total.length > 0 && <div className="mt-3"><p className="mb-3 text-sm text-ink-3">Teach again</p><Bars t={total} max={3} /></div>}
    </div>
  );
}
