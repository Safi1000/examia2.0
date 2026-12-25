"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GROUPS, staffItems } from "@/components/admin/Sidebar";
import { useAuth } from "@/lib/auth-context";
import { openBoardTab } from "@/lib/in-app";
import { isTa } from "@/lib/staff";
import { cn } from "@/lib/cn";

/**
 * The console's menu while a tablet is held upright: the same pages in the same order as the
 * side menu, as a slim strip, so the page beside it gets the width. More opens the full menu.
 */
export function Rail({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const { session } = useAuth();
  const here = (item: { href: string; also?: string[] }) => [item.href, ...(item.also ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
  const groups = isTa(session) ? [{ title: "Your work", items: staffItems(session).slice(0, 8) as (typeof GROUPS)[number]["items"] }] : GROUPS.filter((g) => !g.fold);
  // A page that lives under More has no place of its own here, so More shows where Hamza is.
  const inMore = !groups.some((g) => g.items.some(here));
  const cell = "flex min-h-[58px] w-full flex-col items-center justify-center gap-1.5 rounded-tile px-0.5 text-xs font-semibold transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] motion-reduce:transition-none";
  const look = (on: boolean) => (on ? "bg-white/[0.07] text-ink" : "text-ink-3");

  return (
    <div className="flex h-full flex-col bg-paper pb-[env(safe-area-inset-bottom)]">
      <nav aria-label="Admin" className="flex-1 space-y-4 overflow-y-auto px-2 py-3 [scrollbar-width:none]">
        {groups.map((g) => (
          <ul key={g.title} aria-label={g.title} className="space-y-0.5">
            {g.items.map((item) => {
              const on = here(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    // In the app the board is a tab of its own: straight to it.
                    onClick={(e) => item.href === "/admin/whiteboard" && openBoardTab() && e.preventDefault()}
                    aria-current={on ? "page" : undefined}
                    className={cn(cell, look(on))}
                  >
                    <item.Icon active={on} className={cn("h-[22px] w-[22px]", on ? "text-ink" : "text-ink-2")} />
                    <span className="max-w-full truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </nav>
      <div className="px-2 pb-3 pt-1">
        <button type="button" onClick={onMore} aria-haspopup="dialog" aria-expanded={moreOpen} className={cn(cell, look(inMore))}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden className={cn("h-[22px] w-[22px] shrink-0", inMore ? "text-ink" : "text-ink-2")}>
            <path d="M5.5 7h13M5.5 12h13M5.5 17h13" />
          </svg>
          More
        </button>
      </div>
    </div>
  );
}
