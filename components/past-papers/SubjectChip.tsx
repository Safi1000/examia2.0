"use client";

import Link from "next/link";
import { MY_SUBJECTS } from "@/lib/my-subjects-list";
import { PICK_LEVELS, openMenu, type Place } from "@/lib/site-menu";
import { cn } from "@/lib/cn";
import { holdClick } from "@/lib/held-click";

/** The subject this page is about. A tap opens the menu's nine subjects, so changing it takes two taps. */
export function SubjectChip({ code, place, className }: { code: string; place: Exclude<Place, "search" | "more">; className?: string }) {
  const s = MY_SUBJECTS.find((x) => x.code === code);
  if (!s) return null;
  const level = PICK_LEVELS.find((l) => l.level === s.level)!.label;
  return (
    <Link
      href="/my-subjects"
      prefetch={false}
      aria-label={`${level} ${s.subject} ${s.code}. Change subject`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        holdClick(e);
        openMenu(place);
      }}
      className={cn(
        "web-only inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-[#2c3034] pl-[18px] pr-4 text-base font-semibold tabular-nums text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[background-color,transform] duration-150 hover:bg-[#353a3f] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold motion-reduce:active:scale-100",
        className,
      )}
    >
      {s.subject} {s.code}
      <span className="text-[15px] font-medium text-muted-foreground">{level}</span>
      <svg aria-hidden viewBox="0 0 14 14" className="h-3.5 w-3.5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 5 4 4 4-4" />
      </svg>
    </Link>
  );
}
