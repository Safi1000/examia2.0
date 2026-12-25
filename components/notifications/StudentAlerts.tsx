"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, Icon, Modal, EmptyState } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyArt, PageHeader } from "@/components/student/PortalKit";
import { useNotifications } from "@/hooks/useNotifications";
import { useReopenAsk } from "@/hooks/useReopenAsk";
import { useNow } from "@/hooks/useNow";
import { needsDoing, useTodo, type Todo } from "@/hooks/useTodo";
import { useAuth } from "@/lib/auth-context";
import { useDataReady, useDatabase } from "@/lib/data/store";
import { studentById, submissionFor } from "@/lib/data/selectors";
import { readPositions } from "@/lib/notes-library";
import { categoryOf, relativeTime } from "@/lib/notifications";
import { earlierOf, type Earlier } from "@/lib/student-alerts";
import { cn } from "@/lib/cn";
import type { Activity } from "@/types";

/**
 * A student's alerts (Hamza, 25 Dec 2026): what still needs doing on top,
 * which empties by itself as the work is done, and what has already happened
 * below it. Nothing to mark as read, and a result shows the mark.
 */

/** How many earlier lines show at first, and how many more each time. */
const PAGE = 15;
/** Seen for this long, an alert counts as read. */
const SEEN_MS = 1500;

/** Tests still to open and homework days away: worth knowing, nothing to do yet. */
const isLater = (x: Todo) => !needsDoing(x);

function useStudentLists() {
  const { session } = useAuth();
  const db = useDatabase();
  const nowMs = useNow();
  const student = session?.studentId ? studentById(db, session.studentId) : null;
  const todo = (useTodo(student, nowMs)?.todo ?? []).filter((x) => !x.key.startsWith("r-"));
  const feed = useNotifications();
  const earlier = useMemo(() => (student ? earlierOf(db, feed.activities, student.id, nowMs) : []), [db, feed.activities, student, nowMs]);
  return { now: todo.filter((x) => !isLater(x)), later: todo.filter(isLater), earlier, feed, nowMs };
}

/** An open ring for something to do, a tick for done, a dot for news (gold until seen). */
function Mark({ kind }: { kind: "todo" | "done" | "news" | "new" }) {
  if (kind === "done")
    return (
      <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success text-paper">
        <Icon.Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  if (kind === "todo") return <span aria-hidden className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-field" />;
  return (
    <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center">
      <span className={cn("h-2 w-2 rounded-full", kind === "new" ? "bg-brand" : "bg-white/20")} />
    </span>
  );
}

const rowClass = "flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-white/[0.025] sm:px-5";

function TodoRow({ x, mark, onOpen, gold }: { x: Todo; mark: "todo" | "news"; onOpen: (href: string, e: React.MouseEvent) => void; /** The page's one gold button sits in this row. */ gold?: boolean }) {
  const ask = useReopenAsk();
  return (
    <li>
      <a
        href={x.href}
        {...(x.outside ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        onClick={(e) => {
          if (x.ask) ask(x.ask);
          if (!x.outside) onOpen(x.href, e);
        }}
        className={rowClass}
      >
        <Mark kind={mark} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-base font-semibold text-ink">{x.title}</span>
          <span className={cn("block text-sm tabular-nums", x.urgent ? "font-semibold text-error" : "text-ink-2")}>{x.meta}</span>
          {x.ask && <span className="block text-sm font-semibold text-ink">{x.cta}</span>}
        </span>
        {!gold && <Icon.ChevronRight className="mt-1 h-4 w-4 shrink-0 text-ink-3" />}
      </a>
      {gold && (
        <div className="px-4 pb-4 sm:px-5">
          <a href={x.href} onClick={(e) => onOpen(x.href, e)} className={buttonClasses({ variant: "primary", fullWidth: true })}>
            {x.focus?.kind === "homework" ? "Open homework" : x.focus?.kind === "test" ? "Start the test" : x.cta}
            <span className="sr-only">: {x.title}</span>
          </a>
        </div>
      )}
    </li>
  );
}

function EarlierRow({ e, unread, nowMs, onOpen, whole }: { e: Earlier; unread: boolean; nowMs: number; onOpen: (a: Activity) => void; /** The page shows a notice in full; the bell keeps it to a line. */ whole: boolean }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(e.a)} className={rowClass}>
        <Mark kind={e.done ? "done" : unread ? "new" : "news"} />
        <span className="min-w-0 flex-1">
          <span className={cn("line-clamp-2 break-words text-base", unread ? "font-semibold text-ink" : "text-ink-2")}>
            {e.title}
            {unread && <span className="sr-only">, new</span>}
          </span>
          {e.line && <span className={cn("block text-sm", e.done ? "font-semibold tabular-nums text-ink" : "text-ink-2", whole ? "whitespace-pre-wrap break-words" : "truncate")}>{e.line}</span>}
          <span className="block text-sm text-ink-3">{relativeTime(e.a.createdAt, nowMs)}</span>
        </span>
      </button>
    </li>
  );
}

const listClass = "divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface";
const label = "mb-2 mt-8 px-1 text-base font-semibold text-ink-2";

/** The whole page. */
export function StudentAlerts({ go }: { go: (href: string) => void }) {
  const ready = useDataReady();
  const { now, later, earlier, feed, nowMs } = useStudentLists();
  const { isUnread, markRead, markAllRead, clearAll, resolveLink, unreadCount } = feed;
  const [limit, setLimit] = useState(PAGE);
  const [confirm, setConfirm] = useState(false);
  // What was new when the page opened stays marked while they look at it.
  const [fresh, setFresh] = useState<Set<string> | null>(null);
  // Tried once for each alert: if saving fails they come back as new, and must not be sent again and again.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !unreadCount || feed.unread.every((a) => tried.current.has(a.id))) return;
    const t = window.setTimeout(() => {
      feed.unread.forEach((a) => tried.current.add(a.id));
      setFresh((had) => new Set([...(had ?? []), ...feed.unread.map((a) => a.id)]));
      markAllRead();
    }, SEEN_MS);
    return () => window.clearTimeout(t);
  }, [ready, unreadCount, markAllRead, feed.unread]);

  if (!ready) return null;
  const lead = now.find((x) => !x.outside);
  const open = (href: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(href);
  };
  const openEarlier = (a: Activity) => {
    if (isUnread(a)) markRead([a.id]);
    const href = resolveLink(a);
    // Internal pages only: never follow an outside link from an alert.
    if (href && href.startsWith("/") && !href.startsWith("//")) go(href);
  };

  return (
    <div className="rise mx-auto max-w-2xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <PageHeader className="mb-6" title={now.length ? `${now.length} ${now.length === 1 ? "thing" : "things"} to do` : "Nothing to do right now"} />
      {now.length > 0 && (
        <ul className={listClass}>
          {now.map((x) => (
            <TodoRow key={x.key} x={x} mark="todo" onOpen={open} gold={x === lead} />
          ))}
        </ul>
      )}
      {later.length > 0 && (
        <>
          <h2 className={label}>Coming up</h2>
          <ul className={listClass}>
            {later.map((x) => (
              <TodoRow key={x.key} x={x} mark="news" onOpen={open} />
            ))}
          </ul>
        </>
      )}
      {earlier.length > 0 ? (
        <>
          <h2 className={label}>Earlier</h2>
          <ul className={listClass}>
            {earlier.slice(0, limit).map((e) => (
              <EarlierRow key={e.a.id} e={e} whole unread={isUnread(e.a) || !!fresh?.has(e.a.id)} nowMs={nowMs} onOpen={openEarlier} />
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {earlier.length > limit ? (
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="min-h-11 px-1 text-sm font-semibold text-ink-2 hover:text-ink">
                Show more
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => setConfirm(true)} className="min-h-11 px-1 text-sm font-semibold text-ink-3 hover:text-ink">
              Clear earlier
            </button>
          </div>
        </>
      ) : (
        !now.length && !later.length && <EmptyState art={<EmptyArt name="empty-all-caught-up" />} title="No alerts yet" message="New tests, homework, results and notices show up here." />
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Clear earlier alerts?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearAll();
                setConfirm(false);
              }}
            >
              Clear
            </Button>
          </>
        }
      >
        <p className="text-base text-ink-2">This empties the Earlier list. Your work and results stay where they are. You can&apos;t undo it.</p>
      </Modal>
    </div>
  );
}

/** The bell's short version: what to do, then the last few alerts. Read only while it is open. */
export function StudentBellList({ go }: { go: (href: string) => void }) {
  const { now, earlier, feed, nowMs } = useStudentLists();
  const open = (href: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(href);
  };
  if (!now.length && !earlier.length) return <p className="px-4 py-8 text-center text-base text-ink-2">Nothing yet.</p>;
  return (
    <ul className="divide-y divide-hairline">
      {now.slice(0, 4).map((x) => (
        <TodoRow key={x.key} x={x} mark="todo" onOpen={open} />
      ))}
      {earlier.slice(0, now.length ? 4 : 8).map((e) => (
        <EarlierRow
          key={e.a.id}
          e={e}
          whole={false}
          unread={feed.isUnread(e.a)}
          nowMs={nowMs}
          onOpen={(a) => {
            if (feed.isUnread(a)) feed.markRead([a.id]);
            const href = feed.resolveLink(a);
            if (href && href.startsWith("/") && !href.startsWith("//")) go(href);
          }}
        />
      ))}
    </ul>
  );
}

/**
 * An alert is read once the thing itself has been seen, however they got to
 * it: a result opened from Home, a test handed in, a note already read. It used
 * to stay unread until that very alert was tapped.
 */
export function useSettledAlerts() {
  const path = usePathname();
  const db = useDatabase();
  const id = useAuth().session?.studentId;
  const { unread, markRead } = useNotifications();
  const tried = useRef(new Set<string>()); // once each, as above
  useEffect(() => {
    if (!id || !unread.length) return;
    const notes = readPositions();
    const seen = unread.filter((a) => {
      if (tried.current.has(a.id)) return false;
      if (a.testId && path === `/results/${a.testId}`) return true;
      if (a.noteId && notes[a.noteId] && notes[a.noteId].at >= +new Date(a.createdAt)) return true;
      const sub = a.testId && categoryOf(a.type) === "tests" ? submissionFor(db, id, a.testId) : null;
      return !!sub && sub.status !== "in_progress";
    });
    seen.forEach((a) => tried.current.add(a.id));
    if (seen.length) markRead(seen.map((a) => a.id));
  }, [path, id, unread, markRead, db]);
}
