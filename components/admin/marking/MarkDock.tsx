"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { TabletMarks } from "@/components/admin/marking/TabletMarks";
import { useTablet } from "@/hooks/useTablet";
import { cn } from "@/lib/cn";
import { WHY } from "@/lib/mark-data";

/** One thing to mark: a part of the paper, or a whole question. */
export type DockItem = { key: string; label: string; max: number; value?: number; /** Only parts ask why marks were lost. */ part?: string; why?: string; note?: string; q: string };

/** What stands beside the marks. The tablet gives each its own place; elsewhere they are one group at the right. */
export type DockParts = { note: React.ReactNode; status: React.ReactNode; total: React.ReactNode; comment: React.ReactNode; release: React.ReactNode };

const big = "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3 text-base font-semibold tabular-nums transition-colors duration-100 active:scale-[0.97] disabled:opacity-50";

/**
 * The marks, always on screen under the paper. Tap a question, tap its mark
 * with the pen, and it moves to the next one: no keyboard, no scrolling. On a
 * laptop the number keys do the same (Enter for the next, Backspace to clear).
 */
export function MarkDock({ items, at, onAt, onMark, onWhy, disabled, mustSayWhy, parts }: {
  items: DockItem[];
  at: string | null;
  onAt: (key: string) => void;
  onMark: (item: DockItem, n: number | null) => void;
  onWhy: (item: DockItem, why: string) => void;
  disabled: boolean;
  /** The assistant gives a reason for every mark under half. */
  mustSayWhy: boolean;
  /** Total and release. */
  parts: DockParts;
}) {
  const row = useRef<HTMLDivElement>(null);
  const tablet = useTablet();
  const typed = useRef<{ key: string; text: string; at: number }>({ key: "", text: "", at: 0 });
  const i = items.findIndex((x) => x.key === at), now = items[i];
  const low = !!now?.part && now.value !== undefined && now.value < now.max / 2;
  const next = () => {
    const to = [...items.slice(i + 1), ...items.slice(0, Math.max(0, i))].find((x) => x.value === undefined);
    if (to) onAt(to.key);
  };
  // Braces matter: newer browsers hand back a promise from scrollIntoView, which an effect must not return.
  const showOpen = useCallback(() => {
    row.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  useEffect(() => {
    showOpen();
  }, [at, showOpen]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (disabled || !now || e.metaKey || e.ctrlKey || e.altKey || el.closest?.("input,textarea,select,[role=dialog],[contenteditable]")) return;
    if (/^\d$/.test(e.key)) {
      const t = typed.current, fresh = t.key !== now.key || Date.now() - t.at > 1200;
      let text = fresh ? e.key : t.text + e.key;
      if (Number(text) > now.max) text = e.key;
      if (Number(text) > now.max) return;
      typed.current = { key: now.key, text, at: Date.now() };
      e.preventDefault();
      onMark(now, Number(text));
      // One digit is the whole mark: on to the next, unless a low mark still wants its reason.
      if (now.max < 10 && !(now.part && Number(text) < now.max / 2)) next();
    } else if (e.key === "Backspace") onMark(now, null);
    else if (e.key === "Enter" && !el.closest?.("button,a")) next();
    else if (e.key === "ArrowRight" && items[i + 1]) onAt(items[i + 1].key);
    else if (e.key === "ArrowLeft" && items[i - 1]) onAt(items[i - 1].key);
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const f = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  /** Give a mark, or take it off when it is the one already given. */
  function give(item: DockItem, n: number) {
    onMark(item, item.value === n ? null : n);
    // A low mark waits for its reason; anything else moves on.
    if (item.value !== n && !(item.part && n < item.max / 2)) next();
  }
  const tabs = items.length > 1 && (
    <div ref={row} className={cn("flex gap-1 overflow-x-auto [scrollbar-width:none]", !tablet && "px-3")}>
      {items.map((x) => {
        const on = x.key === at, short = mustSayWhy && !!x.part && x.value !== undefined && x.value < x.max / 2 && !x.why;
        return (
          <button key={x.key} type="button" aria-current={on} onClick={() => onAt(x.key)} aria-label={`Question ${x.label}, ${x.value === undefined ? "not marked" : `${x.value} of ${x.max}`}`} className={cn("flex h-12 min-w-[3.75rem] shrink-0 flex-col items-center justify-center rounded-tile px-2 leading-tight transition-colors duration-150", on ? "bg-ink text-paper" : "hover:bg-white/[0.06]")}>
            <span className={cn("text-xs", on ? "text-paper/70" : "text-ink-3")}>{x.label}</span>
            <span className={cn("text-sm font-semibold tabular-nums", !on && (short ? "text-warning" : x.value === undefined ? "text-ink-3" : "text-ink"))}>{x.value ?? " "}<span className="font-normal opacity-60">/{x.max}</span></span>
          </button>
        );
      })}
    </div>
  );
  if (tablet) {
    return <TabletMarks {...{ items, now, tabs, disabled, mustSayWhy, low, parts }} give={(n) => now && give(now, n)} clear={() => now && onMark(now, null)} onWhy={(w) => { if (now) onWhy(now, w); next(); }} onLayout={showOpen} />;
  }

  return (
    <section aria-label="Marks" className="shrink-0 bg-surface pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+var(--app-dock,0px))] pt-2">
      {tabs}
      <div className="mt-1.5 flex items-center gap-3 px-3 max-md:flex-wrap">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] max-md:basis-full" role="group" aria-label={now ? `Marks for question ${now.label}` : undefined}>
          {now && !disabled && (now.max <= 30 ? (
            Array.from({ length: now.max + 1 }, (_, n) => (
              <button
                key={n}
                type="button"
                aria-pressed={now.value === n}
                onClick={(e) => {
                  e.currentTarget.blur();
                  give(now, n);
                }}
                className={cn(big, now.value === n ? "bg-ink text-paper" : "bg-white/[0.07] text-ink hover:bg-white/[0.14]")}
              >
                {n}
              </button>
            ))
          ) : (
            <>
              <button type="button" aria-label="One mark less" className={cn(big, "bg-white/[0.07]")} onClick={() => onMark(now, Math.max(0, (now.value ?? 0) - 1))}>−</button>
              <input inputMode="numeric" autoComplete="off" aria-label={`Marks out of ${now.max}`} value={now.value ?? ""} onFocus={(e) => e.target.select()} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); onMark(now, d ? Math.min(now.max, Number(d)) : null); }} className="h-11 w-20 rounded-field border border-field bg-surface text-center text-base font-semibold tabular-nums text-ink focus-visible:outline-2 focus-visible:outline-brand" />
              <button type="button" aria-label="One mark more" className={cn(big, "bg-white/[0.07]")} onClick={() => onMark(now, Math.min(now.max, (now.value ?? 0) + 1))}>+</button>
              <span className="pl-1 text-sm text-ink-3">of {now.max}</span>
            </>
          ))}
          {low && !disabled && (
            <span className="flex shrink-0 items-center gap-1 pl-3" role="group" aria-label="Lost on">
              <span className={cn("pr-1 text-sm", mustSayWhy && !now.why ? "font-semibold text-warning" : "text-ink-3")}>Lost on</span>
              {WHY.map((w) => (
                <button key={w} type="button" aria-pressed={now.why === w} onClick={(e) => { e.currentTarget.blur(); onWhy(now, w); next(); }} className={cn(big, "text-sm", now.why === w ? "bg-ink text-paper" : "bg-white/[0.07] text-ink hover:bg-white/[0.14]")}>{w}</button>
              ))}
            </span>
          )}
          {now?.note && !low && <span className="shrink-0 pl-3 text-sm text-ink-3">{now.note}</span>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {parts.note}
          {parts.status}
          {parts.total}
          {parts.comment}
          {parts.release}
        </div>
      </div>
    </section>
  );
}
