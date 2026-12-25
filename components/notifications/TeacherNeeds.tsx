"use client";

import { Icon } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { useDatabase } from "@/lib/data/store";
import { useNow } from "@/hooks/useNow";
import { isTa } from "@/lib/staff";
import { staffAllowed } from "@/lib/staff-areas";
import { teacherNeeds, type Need } from "@/lib/teacher-needs";
import { relativeTime } from "@/lib/notifications";

/** What is waiting for this teacher or assistant now. Empty for a student. */
export function useTeacherNeeds(): Need[] {
  const db = useDatabase();
  const { session } = useAuth();
  const nowMs = useNow();
  if (session?.role !== "admin") return [];
  return teacherNeeds(db, nowMs, isTa(session) ? staffAllowed(session.staffAccess) : null);
}

/** One line for each thing waiting. The whole row opens it. */
export function NeedRows({ needs, onOpen }: { needs: Need[]; onOpen: (href: string) => void }) {
  const now = useNow();
  return (
    <ul>
      {needs.map((n) => (
        <li key={n.key}>
          <button type="button" onClick={() => onOpen(n.href)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-surface-2">
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-ink">{n.title}</span>
              <span className="block truncate text-sm text-ink-2">{n.meta}</span>
              <span className="block text-sm text-ink-3">{relativeTime(new Date(n.at).toISOString(), now)}</span>
            </span>
            <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
