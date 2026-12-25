"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Card } from "@/components/ui";
import { Face } from "@/components/admin/brief/parts";
import { panelTitle } from "@/components/admin/surface";
import { useAttention } from "@/hooks/useAttention";
import { speakLine } from "@/lib/attention";
import { displayName } from "@/lib/display-name";

/**
 * Hamza only: the same names as Today's list, for Analytics and Activity. The
 * messages live on Today, so each name opens the student and the last line
 * goes there.
 */
export function SpeakCard({ className }: { className?: string }) {
  const { speak, loading } = useAttention();
  return (
    <Card className={`p-5 sm:p-6 ${className ?? ""}`}>
      <h2 className={panelTitle}>Who to speak to today</h2>
      {speak.top.length === 0 ? (
        <p className="mt-2 text-sm text-ink-3">{loading ? "Checking." : "Nobody needs a word right now."}</p>
      ) : (
        <ul className="mt-2">
          {speak.top.map((r) => {
            const name = displayName(r.student.username) || r.student.username;
            return (
              <li key={r.student.id}>
                <Link href={`/admin/roster/${r.student.id}`} className="-mx-2 flex min-h-12 items-start gap-3 rounded-field px-2 py-2 transition-colors hover:bg-white/[0.025]">
                  <Face k={{ name, photo: r.student.photoUrl }} />
                  <span className="min-w-0">
                    <span className="block truncate text-base font-semibold text-ink">{name}</span>
                    <span className="block text-sm text-ink-2">{speakLine(r)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/admin/today#attention" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 hover:text-ink">
        Message them from Today
      </Link>
    </Card>
  );
}

/** Draws nothing: hands the same list to a page that marks or sorts by it (Students). */
export function SpeakFeed({ onList }: { onList: (ids: string[]) => void }) {
  const { speak } = useAttention();
  const key = speak.top.map((r) => r.student.id).join();
  useEffect(() => onList(key ? key.split(",") : []), [key, onList]);
  return null;
}
