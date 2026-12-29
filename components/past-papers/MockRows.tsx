"use client";

import Link from "next/link";
import { QUESTIONS, usePlace } from "./mock-store";

/** How far this device has got in one mock. */
function Where({ id, answers }: { id: string; answers: string }) {
  const place = usePlace(id);
  if (place === undefined) return null;
  if (!place) return <>Not started</>;
  if (!place.done) return <>Question {place.i + 1} of 40</>;
  const score = [...place.a].filter((l, i) => l === answers[i]).length;
  return (
    <span className="font-semibold text-foreground">
      {score} out of {QUESTIONS}
    </span>
  );
}

/** One line per mock: tap to open, with the score or the place kept on this device. */
export function MockRows({ rows }: { rows: Array<{ id: string; href: string; name: string; detail: string; answers: string }> }) {
  return (
    <ul className="mt-4">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            prefetch={false}
            href={r.href}
            className="group flex min-h-[72px] items-center gap-4 rounded-sm py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold text-foreground">{r.name}</span>
              <span className="block text-base text-muted-foreground">{r.detail}</span>
            </span>
            <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">
              <Where id={r.id} answers={r.answers} />
            </span>
            <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-colors duration-150 group-hover:text-foreground" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m8 5 5 5-5 5" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
