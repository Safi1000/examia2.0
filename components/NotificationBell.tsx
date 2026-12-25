"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Icon } from "@/components/ui";
import { NeedRows, useTeacherNeeds } from "@/components/notifications/TeacherNeeds";
import { StudentBellList, useSettledAlerts } from "@/components/notifications/StudentAlerts";
import { useNotifications } from "@/hooks/useNotifications";
import { useBackClosesMenu } from "@/components/student/useBackToClose";

/**
 * Notification bell, in both headers. A teacher's rings only for something
 * waiting on them (lib/teacher-needs.ts); a student's counts what they haven't
 * seen yet and opens on what they still have to do. Rows arrive by Supabase
 * realtime (see store.subscribeToActivities). Nothing here polls.
 */
export function NotificationBell() {
  const router = useRouter();
  const { session } = useAuth();
  const teacher = session?.role === "admin";
  const { unreadCount } = useNotifications();
  const needs = useTeacherNeeds();
  useSettledAlerts();
  const count = teacher ? needs.length : unreadCount;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);

  // The bell is shared by both shells, but the two route groups have different
  // layouts and guards — sending an admin to the student route would bounce
  // them to /login.
  const allHref = teacher ? "/admin/notifications" : "/notifications";

  // Close on outside tap / Escape. pointerdown, not mousedown: iPhone may not
  // send a mouse event for a tap on a blank area, which left the menu stuck open.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    // Escape closes and hands focus back to the bell (it was left on a row that had gone).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      bell.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // The phone's Back closes the open list first; a page opened from it takes its place in history.
  const leave = useBackClosesMenu(open, () => setOpen(false));

  // Internal pages only: never follow an outside link from a notification.
  function go(href: string) {
    const inside = href.startsWith("/") && !href.startsWith("//");
    if (inside) leave();
    setOpen(false);
    if (inside) router.replace(href);
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={bell}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={count ? `Notifications (${count} ${teacher ? "waiting for you" : "new"})` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
      >
        <Icon.Bell className="h-5 w-5" />
        {count > 0 && (
          // On the bell's shoulder, so the bell itself can still be seen.
          <span
            aria-hidden
            className="absolute left-[25px] top-0 flex min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-xs font-bold leading-[18px] text-paper tabular-nums"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        // Phones: pinned to the screen edges just under the header (the bell
        // sits mid-header, so hanging the panel off it ran past the left edge).
        // From sm up: hangs from the bell as before.
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-4 top-[76px] z-50 animate-scale-in overflow-hidden rounded-tile border border-hairline-strong bg-surface shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[22rem]"
        >
          <div className="flex min-h-12 items-center border-b border-hairline px-4">
            <p className="text-base font-semibold text-ink">{!teacher ? "Your alerts" : needs.length ? (needs.length === 1 ? "1 needs you" : `${needs.length} need you`) : "Nothing needs you"}</p>
          </div>

          <div className="max-h-[min(24rem,calc(100dvh-14rem))] overflow-y-auto overscroll-contain">
            {!teacher ? <StudentBellList go={go} /> : needs.length ? <NeedRows needs={needs} onOpen={go} /> : <p className="px-4 py-8 text-center text-base text-ink-2">You&apos;re all caught up.</p>}
          </div>

          <div className="border-t border-hairline">
            <button
              onClick={() => go(allHref)}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              {teacher ? "Show everything" : "Show all"}
              <Icon.ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
