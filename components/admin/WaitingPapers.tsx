"use client";

import Link from "next/link";
import type { WaitingTest } from "@/lib/monthly-report";

const ROW = "-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-field px-2 py-2.5 transition-colors hover:bg-white/[0.025]";

/** "Thu 9:00 PM", in Pakistan time whatever the laptop is set to. */
const closes = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(",", "").replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());

/** "1 paper", "3 papers". */
export const papers = (n: number) => `${n} ${n === 1 ? "paper" : "papers"}`;

/**
 * The papers that keep monthly reports back, each a tap from its marking page.
 * A test still running is one line however many students it holds: there is
 * nothing to check there yet.
 */
export function WaitingPapers({ items, limit = Infinity }: { items: Array<WaitingTest & { name?: string }>; limit?: number }) {
  const toCheck = items.filter((w) => w.state !== "open");
  const running = [...new Map(items.filter((w) => w.state === "open").map((w) => [w.test.id, w.test])).values()];
  return (
    <>
      <ul className="divide-y divide-hairline">
        {toCheck.slice(0, limit).map((w) => (
          <li key={w.submissionId}>
            <Link href={`/admin/grading/${w.submissionId}`} className={ROW}>
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold text-ink">{w.name ?? w.test.title}</span>
                {w.name && <span className="block truncate text-sm text-ink-2">{w.test.title}</span>}
              </span>
              <span className="shrink-0 text-sm font-semibold text-ink-2">{w.state === "mark" ? "Check" : "Release"}</span>
            </Link>
          </li>
        ))}
        {running.map((t) => (
          <li key={t.id}>
            <Link href={`/admin/tests/${t.id}`} className={ROW}>
              <span className="min-w-0 truncate text-base font-semibold text-ink">{t.title}</span>
              <span className="shrink-0 text-sm text-ink-3">Open until {closes(t.closesAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {toCheck.length > limit && (
        <Link href="/admin/submissions" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 hover:text-ink">
          See all {toCheck.length}
        </Link>
      )}
    </>
  );
}
