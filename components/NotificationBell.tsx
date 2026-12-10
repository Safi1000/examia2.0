"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Button, Icon, Modal } from "@/components/ui";
import { NotificationItem } from "@/components/notifications/NotificationItem";
import { useNotifications } from "@/hooks/useNotifications";
import { useBackClosesMenu } from "@/components/student/useBackToClose";
import type { Activity } from "@/types";

/** The dropdown is a preview, not the archive — the full history lives at /notifications. */
const PREVIEW_COUNT = 10;

/**
 * Notification bell. Sits beside Sign out in both the student and admin
 * headers. Rows arrive by Supabase realtime (see store.subscribeToActivities)
 * and persist in the `activities` table, so the feed and its read state survive
 * a refresh. Nothing here polls.
 */
export function NotificationBell() {
  const router = useRouter();
  const { session } = useAuth();
  const { activities, copiesOf, unreadCount, isUnread, markRead, markAllRead, clearOne, clearAll, resolveLink } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);

  // The bell is shared by both shells, but the two route groups have different
  // layouts and guards — sending an admin to the student route would bounce
  // them to /login.
  const allHref = session?.role === "admin" ? "/admin/notifications" : "/notifications";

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

  const preview = activities.slice(0, PREVIEW_COUNT);

  function onSelect(a: Activity) {
    if (isUnread(a)) markRead([a.id]);
    const href = resolveLink(a);
    // Internal pages only: never follow an outside link from a notification.
    const go = !!href && href.startsWith("/") && !href.startsWith("//");
    if (go) leave();
    setOpen(false);
    if (go && href) router.replace(href);
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={bell}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
      >
        <Icon.Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute right-0.5 top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-xs font-bold leading-[18px] text-paper tabular-nums ring-2 ring-paper"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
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
          <div className="flex items-center justify-between border-b border-hairline py-1 pl-4 pr-2">
            <p className="text-base font-semibold text-ink">Notifications</p>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-ink-2 hover:text-ink"
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-[min(24rem,calc(100dvh-14rem))] overflow-y-auto overscroll-contain">
            {preview.length === 0 ? (
              <p className="px-4 py-8 text-center text-base text-ink-2">Nothing yet.</p>
            ) : (
              preview.map((a) => (
                <NotificationItem
                  key={a.id}
                  activity={a}
                  unread={isUnread(a)}
                  copies={session?.role === "student" ? 1 : copiesOf(a)}
                  onSelect={onSelect}
                  onClear={clearOne}
                />
              ))
            )}
          </div>

          <div className="border-t border-hairline">
            <button
              onClick={() => { leave(); setOpen(false); router.replace(allHref); }}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              Show all notifications
              <Icon.ChevronRight className="h-4 w-4" />
            </button>

            {activities.length > 0 && (
              <button
                onClick={() => setConfirmClear(true)}
                className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-hairline px-4 py-2.5 text-sm font-semibold text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
              >
                <Icon.Trash className="h-4 w-4" />
                Clear all notifications
              </button>
            )}
          </div>
        </div>
      )}

      {/* Portals out of the dropdown, so closing the dropdown behind it is fine. */}
      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear all notifications?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => { clearAll(); setConfirmClear(false); setOpen(false); }}
            >
              Clear all
            </Button>
          </>
        }
      >
        <p className="text-base text-ink-2">
          Are you sure you want to clear all your notifications?
        </p>
        <p className="mt-2 text-sm text-ink-3">
          This empties your list. You can&apos;t undo it.
        </p>
      </Modal>
    </div>
  );
}
