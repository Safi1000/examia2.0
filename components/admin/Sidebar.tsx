"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getStore, useDatabase } from "@/lib/data/store";
import { useAdminFilter } from "@/lib/admin-filter";
import { useAuth } from "@/lib/auth-context";
import { LogoTight } from "@/components/Brand";
import { CohortDot, Icon, chipClass } from "@/components/ui";
import { NavIcon } from "@/components/nav/NavIcons";
import { cn } from "@/lib/cn";
import type { Session } from "@/types";
import { openBoardTab } from "@/lib/in-app";
import { isTa, taHome, taMayOpen } from "@/lib/staff";

/** Recordings: a stack of videos with a play mark (gold when active), drawn like the other menu icons. */
function RecordingsIcon({ active, className }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("h-5 w-5 shrink-0", className)}>
      <rect x="3.5" y="7" width="17" height="12.5" rx="2.5" />
      <path d="M6.5 4.5h11" />
      <g fill={active ? "var(--color-brand)" : "currentColor"} stroke={active ? "var(--color-brand)" : "currentColor"} className="transition-colors duration-200">
        <path d="M10.5 10.6v5.3l4.4-2.65z" strokeWidth="1" />
      </g>
    </svg>
  );
}

// Grouped by the job you're doing, so the list reads as a console, not a
// pile of links. `also` lists pages reached from an item that have no item of
// their own, so the menu still shows where you are.
export const GROUPS: Array<{ title: string; fold?: boolean; items: Array<{ href: string; label: string; Icon: (typeof NavIcon)[keyof typeof NavIcon]; also?: string[] }> }> = [
  {
    title: "Teach",
    items: [
      { href: "/admin/today", label: "Today", Icon: NavIcon.Today },
      { href: "/admin/classes", label: "Classes", Icon: NavIcon.Classes },
      { href: "/admin/recordings", label: "Recordings", Icon: RecordingsIcon },
      { href: "/admin/whiteboard", label: "Whiteboard", Icon: NavIcon.Board },
    ],
  },
  {
    title: "Work",
    items: [
      { href: "/admin/tests", label: "Tests", Icon: NavIcon.Tests },
      { href: "/admin/submissions", label: "Marking", Icon: NavIcon.Inbox, also: ["/admin/grading"] },
      { href: "/admin/assignments", label: "Homework", Icon: NavIcon.Assignments },
      { href: "/admin/notes", label: "Notes", Icon: NavIcon.Notes },
      { href: "/admin/papers", label: "Past papers", Icon: NavIcon.Papers },
    ],
  },
  {
    title: "Students",
    items: [
      { href: "/admin/roster", label: "Roster", Icon: NavIcon.Roster },
      { href: "/admin/attendance", label: "Attendance", Icon: NavIcon.Attendance },
    ],
  },
  {
    // The pages opened now and then: folded away so the ten used every day are all that show.
    title: "More",
    fold: true,
    items: [
      { href: "/admin/announcements", label: "Announcements", Icon: NavIcon.Megaphone },
      { href: "/admin/bank", label: "Question bank", Icon: NavIcon.Bank },
      { href: "/admin/activity", label: "Activity", Icon: NavIcon.Progress },
      { href: "/admin/analytics", label: "Analytics", Icon: NavIcon.Analytics },
      { href: "/admin/cohorts", label: "Cohorts", Icon: NavIcon.Cohorts },
      { href: "/admin/export", label: "Export", Icon: NavIcon.Export },
      { href: "/admin/settings", label: "Settings", Icon: NavIcon.Settings, also: ["/admin/leads"] },
    ],
  },
];

const STAFF_DAILY = ["/admin/todo", "/admin/submissions", "/admin/assignments"];
/** What a staff member may open, the daily work first. */
export function staffItems(session: Session | null) {
  const all = [{ href: "/admin/todo", label: "To do", Icon: NavIcon.Today }, ...GROUPS.flatMap((g) => g.items)].filter((i) => taMayOpen(i.href, session));
  return all.sort((a, b) => Number(STAFF_DAILY.includes(b.href)) - Number(STAFF_DAILY.includes(a.href)));
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const db = useDatabase();
  const { logout, session } = useAuth();
  const ta = isTa(session);
  // A staff member's menu: the daily work, then anything else switched on for them folded under More.
  const mine = ta ? staffItems(session) : [];
  const daily = mine.filter((i) => STAFF_DAILY.includes(i.href)), extra = mine.filter((i) => !STAFF_DAILY.includes(i.href));
  const groups: typeof GROUPS = !ta ? GROUPS : daily.length ? [{ title: "Your work", items: daily }, ...(extra.length ? [{ title: "More", fold: true, items: extra }] : [])] : [{ title: "Your work", items: extra }];
  const { cohortId, setCohortId } = useAdminFilter();
  const cohorts = db.cohorts.filter((c) => c.active);
  const isActive = (item: { href: string; also?: string[] }) => [item.href, ...(item.also ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
  // "More" opens by a tap, and stays open while one of its pages is the one on screen.
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    // Clear of the phone app's tab bar too: it used to cover Sign out.
    <div className="flex h-full flex-col bg-paper pb-[max(env(safe-area-inset-bottom),var(--app-dock,0px))]">
      <div className="px-5 pb-5 pt-6">
        <Link href={ta ? taHome(session) : "/admin/today"} onClick={onNavigate} className="inline-flex">
          <LogoTight className="h-[22px]" />
        </Link>
        <p className="label-quiet mt-3 text-ink-3">Teacher console</p>
      </div>

      {/* The list scrolls when the window is short; it fades out at the bottom so a half-hidden item reads as "more below", not as clipped. */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6 [mask-image:linear-gradient(to_bottom,#000_calc(100%-24px),transparent)]" aria-label="Admin">
        {groups.map((g: (typeof GROUPS)[number]) => {
          const open = !g.fold || moreOpen || g.items.some(isActive);
          return (
          <div key={g.title}>
            {g.fold ? (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setMoreOpen(!open)}
                className="label-quiet flex min-h-10 w-full items-center justify-between rounded-field px-3 text-ink-3 transition-colors hover:text-ink-2 max-md:min-h-11"
              >
                {g.title}
                <Icon.ChevronRight className={cn("h-4 w-4 transition-transform duration-200 ease-[var(--ease-out)]", open && "rotate-90")} />
              </button>
            ) : (
              <p className="label-quiet px-3 pb-1.5 text-ink-3">{g.title}</p>
            )}
            {ta && !g.items.length && <p className="px-3 text-sm text-ink-3">Nothing is switched on for you yet. Message Hamza.</p>}
            <ul className={cn("space-y-0.5", !open && "hidden")}>
              {g.items.map((item) => {
                const active = isActive(item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={(e) => {
                        // In the app the board is a tab of its own: straight to it.
                        if (item.href === "/admin/whiteboard" && openBoardTab()) e.preventDefault();
                        onNavigate?.();
                      }}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex min-h-10 items-center gap-3 rounded-field px-3 text-sm font-semibold transition-colors duration-150 max-md:min-h-11 pointer-coarse:min-h-11",
                        active
                          ? "bg-white/[0.07] text-ink"
                          : "text-ink-3 hover:bg-white/[0.035] hover:text-ink",
                      )}
                    >
                      <item.Icon active={active} className={cn("h-5 w-5", active ? "text-ink" : "text-ink-3 group-hover:text-ink-2")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          );
        })}

        {/* One cohort switched on: there is nothing to choose between, so the filter is not shown. */}
        <div className={cohorts.length > 1 ? undefined : "hidden"}>
          <p className="label-quiet px-3 pb-1.5 text-ink-3">Viewing</p>
          {/* Switched-off cohorts drop out of the filter, but stay on the
              Cohorts page where they can be switched back on. */}
          <div className="flex flex-wrap gap-1.5 px-2">
            <button
              type="button"
              onClick={() => setCohortId(null)}
              aria-pressed={cohortId === null}
              className={chipClass(cohortId === null)}
            >
              All
            </button>
            {cohorts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCohortId(cohortId === c.id ? null : c.id)}
                aria-pressed={cohortId === c.id}
                className={cn(chipClass(cohortId === c.id), "max-w-full")}
              >
                <CohortDot color={c.color} />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Who's signed in, and the way out. */}
      <div className="surface m-3 flex items-center gap-3 rounded-tile p-2.5 md:max-xl:pl-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-ink ring-1 ring-inset ring-hairline md:max-xl:hidden">
          {ta ? (session?.staffName || "St").slice(0, 2).toUpperCase() : "HS"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{ta ? session?.staffName || "Staff" : "Hamza Sadakat"}</span>
          <span className="block text-xs text-ink-3">{ta ? "Staff" : "Teacher"}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            // Signing out drops marking still on its way: ask first.
            if (getStore().pendingSaves() && !window.confirm("A mark hasn't saved yet. Sign out anyway?")) return;
            // Close the phone menu first, so it isn't still open (and holding the page) after signing back in.
            onNavigate?.();
            logout();
            router.replace("/admin");
          }}
          aria-label="Sign out"
          title="Sign out"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-white/[0.05] hover:text-ink"
        >
          <NavIcon.Logout className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
