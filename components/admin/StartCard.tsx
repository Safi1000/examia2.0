"use client";

import Link from "next/link";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { inApp, openBoardTab, useInApp } from "@/lib/in-app";
import { levelName, clock, span, type DaySlot } from "@/lib/timetable";

/** "Start class": the one thing Hamza needs as a class comes up. */
export function StartCard({ slot, url, nowMs, children }: { slot: DaySlot; url: string | null; nowMs: number; /** The class at a glance; gone once the class starts, so students never see it on a shared screen. */ children?: React.ReactNode }) {
  const live = nowMs >= slot.startMs;
  const app = useInApp();
  const mins = Math.max(1, Math.round((slot.startMs - nowMs) / 60_000));
  // The one gold-tinted card in the console: the class that is about to start.
  return (
    <section className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-card border border-brand/25 bg-[color-mix(in_srgb,var(--color-brand)_6%,var(--color-surface))] p-5 sm:p-6">
      <div>
        <p className="label-quiet flex items-center gap-2 text-brand">
          <span className="h-2 w-2 rounded-full bg-brand" />
          {live ? "Live now" : mins < 60 ? `Starts in ${mins} min` : `Next at ${clock(slot.start)}`}
        </p>
        <h2 className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-ink">
          {slot.subject} <span className="text-base font-semibold text-ink-2">{levelName(slot)}</span>
        </h2>
        <p className="mt-0.5 text-sm tabular-nums text-ink-2">
          {span(slot.start, slot.end)}
        </p>
      </div>
      {url && slot.startMs - nowMs > 3 * 3_600_000 ? null : url ? (
        <div className="flex flex-col items-end gap-1.5">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              // The app is on the tablet, where Hamza writes: its own Board tab comes forward behind Meet, never the
              // laptop's sharing board. (An older app can't switch tabs by itself: this page then stays as it is.)
              if (inApp()) return void setTimeout(openBoardTab, 300);
              // One tap: Meet opens in a new tab, and this tab becomes the board, ready to share.
              setTimeout(() => window.location.assign("/teach/present"), 300);
            }}
            className={buttonClasses({ size: "lg" })}
          >
            Start class <Icon.ChevronRight className="h-4 w-4" />
          </a>
          <p className="text-xs text-ink-3">{app ? "Opens Meet. Come back here for the board." : "Opens Meet, and turns this tab into the board to share."}</p>
        </div>
      ) : (
        <div className="flex max-w-[18rem] flex-col items-start gap-2 sm:items-end">
          <p className="text-sm text-ink-2 sm:text-right">No Meet link yet. Paste one on Classes, under More on this class.</p>
          <Link href="/admin/classes" className={buttonClasses({ variant: "secondary" })}>
            Add the Meet link <Icon.ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      )}
      {!live && children}
    </section>
  );
}
