"use client";

import Link from "next/link";
import { useNotifications } from "@/hooks/useNotifications";
import { useNow } from "@/hooks/useNow";
import { relativeTime } from "@/lib/notifications";
import { Card } from "@/components/ui";
import { panelTitle } from "@/components/admin/surface";
import { isReopenAsk } from "@/lib/reopen-ask";
import type { ActivityType } from "@/types";

/** What students did, as it happens. It used to fill the bell. */
const DID: ActivityType[] = ["test_started", "test_submitted", "test_completed", "notes_accessed", "notes_downloaded"];
const SHOW = 6;

export function LatestEvents() {
  const { activities } = useNotifications();
  const now = useNow();
  const list = activities.filter((a) => DID.includes(a.type) && !isReopenAsk(a)).slice(0, SHOW);
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className={panelTitle}>Latest from students</h2>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-ink-3">Nothing yet.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {list.map((a) => (
            <li key={a.id} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink-2" title={a.title}>{a.title}</span>
              <span className="shrink-0 whitespace-nowrap text-ink-3">{relativeTime(a.createdAt, now)}</span>
            </li>
          ))}
        </ul>
      )}
      <Link href="/admin/notifications" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 hover:text-ink">
        See everything
      </Link>
    </Card>
  );
}
