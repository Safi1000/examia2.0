"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { WHY } from "@/lib/mark-data";
import type { DockItem, DockParts } from "@/components/admin/marking/MarkDock";

/** One number, a full fingertip wide. They stand this close when there are many. */
const PILL = 44, SNUG = 2, ROOMY = 4;
/** What the other things need, at their longest words: the total, Comment, Release and next, the five reasons, a status. */
const TOTAL = 76, COMMENT = 88, RELEASE = 152, REASONS = 548, STATUS = 160, AND = 44;
const need = (n: number, gap = SNUG) => n * PILL + (n - 1) * gap;

const pill = "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-base font-semibold tabular-nums transition-[background-color,color,opacity] duration-100 active:scale-[0.97] motion-reduce:active:scale-100 disabled:opacity-30";
const tone = (on: boolean) => (on ? "bg-ink text-paper" : "bg-white/[0.07] text-ink");

/**
 * The marks on the teaching tablet, in at most three rows that keep their
 * height, so the answer above never moves. Every mark is in view: one row of
 * numbers when they all fit, or tens and then ones (27 is 20 and 7).
 * Held wide the numbers stand beside the total, by the writing hand.
 */
export function TabletMarks({ items, now, tabs, disabled, mustSayWhy, low, give, clear, onWhy, onLayout, parts }: {
  items: DockItem[];
  now: DockItem | undefined;
  tabs: React.ReactNode;
  disabled: boolean;
  mustSayWhy: boolean;
  low: boolean;
  give: (n: number) => void;
  clear: () => void;
  onWhy: (why: string) => void;
  /** The question row changed its width: bring the open question back into view. */
  onLayout: () => void;
  parts: DockParts;
}) {
  const [width, setWidth] = useState(() => window.innerWidth);
  const box = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const seen = new ResizeObserver(read);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  // Tens chosen, ones still to come. Nothing is saved until the mark is whole, so a half finished one can't go out.
  const [half, setHalf] = useState<{ key: string; tens: number } | null>(null);

  const room = width - 24, wide = width >= 1100, narrow = width < 800;
  const showing = !!now && !disabled, max = now?.max ?? 0, byPart = items.some((x) => x.part);
  // Narrow (split screen, or the menu open): Release moves up beside the questions, so the reasons still fit below.
  const up = narrow && !!tabs && showing;
  const beside = wide ? TOTAL + COMMENT + RELEASE + 16 : byPart && !up ? TOTAL : 0;
  const space = room - beside - (wide && !tabs ? STATUS : 0);
  const single = need(max + 1) <= space;
  const tensCount = Math.floor(max / 10) + 1;
  const split = !single && need(tensCount) + need(10) + AND > space;
  const gap = { gap: need(max + 1, ROOMY) <= space || !single ? ROOMY : SNUG };
  const pair = { gap: need(tensCount, ROOMY) + need(10, ROOMY) + AND <= space || split ? ROOMY : SNUG };
  const reasons = low && showing;
  // Held wide the reasons stand left of the numbers; with many numbers, right above them.
  const above = wide && (!single || need(max + 1, ROOMY) + REASONS + 24 > space);
  useEffect(() => {
    onLayout();
  }, [width, above, reasons, onLayout]);

  const tens = now?.value !== undefined ? Math.floor(now.value / 10) : half?.key === now?.key ? half?.tens : undefined;
  const ones = now?.value !== undefined ? now.value % 10 : undefined;
  function pickTens(t: number) {
    if (!now || (t === tens && now.value !== undefined)) return;
    // 40 out of 40: there is nothing left to choose.
    if (t * 10 === max) return give(max);
    if (now.value !== undefined) clear();
    setHalf({ key: now.key, tens: t });
  }
  function pickOnes(n: number) {
    setHalf(null);
    give((tens ?? 0) * 10 + n);
  }

  const one = showing && single && (
    <div className="flex shrink-0 items-center" style={gap} role="group" aria-label={`Marks for question ${now.label}`}>
      {Array.from({ length: max + 1 }, (_, n) => (
        <button key={n} type="button" aria-pressed={now.value === n} onClick={(e) => { e.currentTarget.blur(); give(n); }} className={cn(pill, tone(now.value === n))}>{n}</button>
      ))}
    </div>
  );
  const tensRow = showing && !single && (
    <div className="flex shrink-0 items-center" style={pair} role="group" aria-label={`Tens for question ${now.label}`}>
      {Array.from({ length: tensCount }, (_, t) => (
        <button key={t} type="button" aria-pressed={tens === t} onClick={(e) => { e.currentTarget.blur(); pickTens(t); }} className={cn(pill, tone(tens === t))}>{t * 10}</button>
      ))}
    </div>
  );
  const onesRow = showing && !single && (
    <div className="flex shrink-0 items-center" style={pair} role="group" aria-label={`Ones for question ${now.label}`}>
      {Array.from({ length: 10 }, (_, n) => (
        <button key={n} type="button" aria-pressed={ones === n} disabled={tens === undefined || tens * 10 + n > max} onClick={(e) => { e.currentTarget.blur(); pickOnes(n); }} className={cn(pill, tone(ones === n))}>{n}</button>
      ))}
    </div>
  );
  const numbers = one || (split ? null : tensRow && (
    <div className="flex shrink-0 items-center">
      {tensRow}
      <span className="w-11 shrink-0 text-center text-sm text-ink-3" aria-hidden>and</span>
      {onesRow}
    </div>
  ));
  const lost = reasons && (
    <div key={now.key} className="flex min-w-0 items-center gap-1 motion-safe:animate-fade-in" role="group" aria-label="Lost on">
      <span className={cn("shrink-0 whitespace-nowrap pr-1.5 text-sm", mustSayWhy && !now.why ? "font-semibold text-warning" : "text-ink-3")}>Lost on</span>
      {WHY.map((w) => (
        <button key={w} type="button" aria-pressed={now.why === w} onClick={(e) => { e.currentTarget.blur(); onWhy(w); }} className={cn(pill, "whitespace-nowrap text-sm", narrow ? "px-2" : "px-3", tone(now.why === w))}>{w}</button>
      ))}
    </div>
  );
  // Which question to answer, or what the stamps add up to: small words in the free space at the left.
  const words = parts.note ?? (now?.note && !reasons ? <span className="text-sm leading-tight text-ink-3">{now.note}</span> : null);
  const row = "flex min-h-11 items-center gap-2";
  const side = <div className="flex min-w-0 flex-1 items-center gap-2 leading-tight">{!tabs && parts.status && <span className="-ml-3 shrink-0">{parts.status}</span>}{words}</div>;

  return (
    <section ref={box} aria-label="Marks" className="flex shrink-0 flex-col gap-1.5 bg-surface px-3 pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+var(--app-dock,0px))] pt-2">
      {tabs && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{tabs}</div>
          {above && lost}
          {parts.status && <span className={cn("shrink-0", !up && "-mr-3")}>{parts.status}</span>}
          {up && <>{parts.total}{parts.release}</>}
        </div>
      )}
      {wide ? (
        <>
          {split && <div className={cn(row, "justify-end")}>{tensRow}</div>}
          <div className={row}>
            {side}
            {!above && lost && <div className="mr-4">{lost}</div>}
            {split ? onesRow : numbers}
            <span className="ml-2">{parts.total}</span>
            {parts.comment}
            {parts.release}
          </div>
        </>
      ) : (
        <>
          {showing && (
            <div className={row}>
              {split ? tensRow : numbers}
              {byPart && !up && <span className="ml-auto">{parts.total}</span>}
            </div>
          )}
          {split && !tabs && <div className={row}>{onesRow}</div>}
          {split && !!tabs && reasons && <div className={row}>{lost}</div>}
          <div className={row}>
            {split && !!tabs ? <div className="flex-1">{onesRow}</div> : lost ? <div className="min-w-0 flex-1">{lost}</div> : side}
            {(!byPart || !showing) && !up && parts.total}
            {parts.comment}
            {!up && parts.release}
          </div>
        </>
      )}
    </section>
  );
}
