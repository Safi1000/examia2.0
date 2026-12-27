"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useStudentAccess } from "@/lib/recordings";
import { cn } from "@/lib/cn";

/**
 * The student's main menu, the same five places as the phone app (27 Dec 2026): Home, Notes, Classes,
 * Tests, Topics. PhoneBar is the floating bar at the thumb, DeskBar the capsule in the header. While a
 * class of theirs is on, Classes turns gold and says "Live"; it still opens Classes, where Join is first.
 */
export type BarPlace = {
  href: string;
  label: string;
  Icon: (p: { active?: boolean; live?: boolean; className?: string }) => React.ReactNode;
  badge?: number;
  /** A class is on right now. One place at most. */
  live?: boolean;
  /** The pages that light this place up. */
  lights: (pathname: string) => boolean;
};

const badgeText = (n: number | undefined) => (n ? (n > 9 ? "9+" : String(n)) : null);

/**
 * Mounted only while a class is on, so nothing is asked of the server the rest of the day: says whether
 * this student joins live classes (false for those taught in person, who never see Live).
 */
export function LiveGate({ studentId, onChange }: { studentId: string; onChange: (on: boolean) => void }) {
  const on = useStudentAccess(studentId).live === true;
  useEffect(() => {
    onChange(on);
    return () => onChange(false);
  }, [on, onChange]);
  return null;
}

export function PhoneBar({ places, pathname }: { places: BarPlace[]; pathname: string }) {
  const at = places.findIndex((p) => p.lights(pathname));
  // The gold disc is its own highlight.
  const lit = at >= 0 && !places[at].live;
  return (
    <nav aria-label="Primary" data-tabbar className="web-only fixed inset-x-3 bottom-3 z-40 mx-auto max-w-[430px] md:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="relative grid h-[68px] grid-cols-5 rounded-full border border-white/[0.08] bg-[linear-gradient(180deg,rgba(42,47,51,0.94),rgba(33,37,40,0.94))] p-1.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75)] backdrop-blur-xl">
        <li
          aria-hidden
          role="presentation"
          className={cn(
            "pointer-events-none absolute inset-y-1.5 left-1.5 w-[calc((100%-12px)/5)] rounded-full bg-[#343A3F] transition-[transform,opacity] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none",
            lit ? "opacity-100" : "opacity-0",
          )}
          style={{ transform: `translateX(${Math.max(at, 0) * 100}%)` }}
        />
        {places.map((p, i) => {
          const active = i === at;
          const badge = p.live ? null : badgeText(p.badge);
          return (
            <li key={p.href} className="relative min-w-0">
              <Link
                href={p.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex h-full flex-col items-center justify-center gap-1 rounded-full text-xs leading-none whitespace-nowrap outline-none transition-[color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink motion-reduce:transition-none motion-reduce:active:scale-100",
                  p.live ? "font-semibold text-brand" : active ? "font-semibold text-ink" : "font-medium text-[#B3B9BD]",
                )}
              >
                {p.live ? (
                  <>
                    {/* Raised out of the bar; the space under it keeps the word on the same line as the others. */}
                    <span aria-hidden className="absolute -top-[30px] left-1/2 flex h-[62px] w-[62px] -translate-x-1/2 animate-fade-up items-center justify-center rounded-full bg-[#262A2E]">
                      <span className="flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[linear-gradient(180deg,#FFD37F,#FBC159_55%,#EDB044)]">
                        <p.Icon live />
                      </span>
                    </span>
                    <span aria-hidden className="h-7" />
                    <span aria-hidden>Live</span>
                    <span className="sr-only">{p.label}, live now</span>
                  </>
                ) : (
                  <>
                    <span className="relative">
                      <p.Icon active={active} />
                      {badge && (
                        <span aria-hidden className="absolute -right-2.5 -top-1 min-w-[18px] rounded-full bg-ink px-1 text-center text-[11px] font-bold leading-[18px] text-paper tabular-nums ring-2 ring-[#272C2F]">
                          {badge}
                        </span>
                      )}
                    </span>
                    {p.label}
                    {badge && <span className="sr-only">, {p.badge} to do</span>}
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** From 768px up. Tablets: the word under the icon, like the phone. Laptops: side by side. */
export function DeskBar({ places, pathname }: { places: BarPlace[]; pathname: string }) {
  return (
    <nav aria-label="Primary" className="hidden md:block">
      <ul className="flex items-center gap-0.5 rounded-full border border-hairline bg-surface/50 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        {places.map((p) => {
          const active = p.lights(pathname);
          const badge = p.live ? null : badgeText(p.badge);
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-12 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-full px-2 text-xs font-semibold transition-colors duration-150 ease-[var(--ease-out)] lg:h-10 lg:flex-row lg:gap-2 lg:px-3.5 lg:text-sm lg:before:absolute lg:before:inset-x-0 lg:before:-inset-y-1 lg:before:content-['']",
                  p.live ? "bg-brand text-on-brand hover:bg-brand-strong" : active ? "bg-[#343A3F] text-ink" : "text-[#B3B9BD] hover:bg-white/[0.04] hover:text-ink",
                )}
              >
                <p.Icon active={active} live={p.live} className="h-[22px] w-[22px]" />
                <span className="leading-none lg:leading-normal">
                  {p.live ? (
                    <>
                      <span aria-hidden>Live</span>
                      <span className="sr-only">{p.label}, live now</span>
                    </>
                  ) : (
                    p.label
                  )}
                </span>
                {badge && (
                  <>
                    <span aria-hidden className="min-w-[18px] rounded-full bg-ink px-1 text-center text-[11px] font-bold leading-[18px] text-paper tabular-nums max-lg:absolute max-lg:right-1.5 max-lg:top-0">
                      {badge}
                    </span>
                    <span className="sr-only">, {p.badge} to do</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
