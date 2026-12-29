"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SearchRow } from "@/lib/past-papers";
import { cn } from "@/lib/cn";
import { matchPapers } from "@/lib/search-match";
import { sendWords } from "@/lib/search-words";

/**
 * One box that finds any paper: the code printed on it (2281/12/M/J/25), the
 * file name (2281_s25_qp_12) or plain words ("economics may june 2024 paper 2").
 * The list of papers loads the first time the box is used.
 */
let rowsPromise: Promise<SearchRow[]> | null = null;
/** Resolves to null when the list can't be fetched (offline, slow network), and forgets the failure so the next try fetches again. */
const loadRows = (): Promise<SearchRow[] | null> =>
  (rowsPromise ??= fetch("/past-papers/search.json").then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<SearchRow[]>;
  })).catch(() => {
    rowsPromise = null;
    return null;
  });

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="ml-1 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m8 5 5 5-5 5" />
  </svg>
);

export function PaperSearch({ autoFocus, compact, quiet, className }: { autoFocus?: boolean; compact?: boolean; quiet?: boolean; className?: string }) {
  const [rows, setRows] = useState<SearchRow[] | null>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);

  const results = useMemo(() => (rows ? matchPapers(rows, q) : []), [rows, q]);
  const shown = results.slice(0, 8);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const [failed, setFailed] = useState(false);
  const warm = () => {
    if (rows) return;
    setFailed(false);
    void loadRows().then((r) => (r ? setRows(r) : setFailed(true)));
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      router.push(shown[active].u);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && q.trim().length > 0;
  return (
    <div ref={box} className={cn("relative", className)}>
      <label htmlFor={`${id}-q`} className={compact || quiet ? "sr-only" : "mb-2 block text-sm font-semibold text-foreground"}>
        Find a paper
      </label>
      <div className="relative">
        <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={`${id}-q`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-activedescendant={showList && shown[active] ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          value={q}
          onFocus={() => {
            warm();
            setOpen(true);
          }}
          onChange={(e) => {
            warm();
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKey}
          placeholder="Try 2281/12 or economics 2024"
          className={cn(
            "w-full rounded-full border border-hairline-strong bg-card pl-14 pr-5 text-base text-foreground transition-colors duration-150 placeholder:text-faint hover:border-white/25 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold",
            compact ? "h-12" : "h-14 md:h-16 md:text-lg",
          )}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {showList && rows ? `${results.length} ${results.length === 1 ? "paper" : "papers"} found` : ""}
      </p>
      {showList && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-card border border-hairline-strong bg-card-raised shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]">
          {!rows && failed ? (
            <div className="px-5 py-4 text-base text-muted-foreground">
              <p>Couldn&apos;t load the list of papers. Check your connection.</p>
              <button type="button" onClick={warm} className="mt-2 inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 hover:decoration-foreground">
                Try again
              </button>
            </div>
          ) : !rows ? (
            <p className="px-5 py-4 text-base text-muted-foreground">Loading papers</p>
          ) : shown.length === 0 ? (
            <div className="px-5 py-4 text-base text-muted-foreground">
              <p>No paper code matches that.</p>
              <Link href="/past-papers/search" onClick={() => sendWords("/past-papers/search", q)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 hover:decoration-foreground">
                Search inside the papers for &ldquo;{q.trim()}&rdquo;
                <Chevron />
              </Link>
            </div>
          ) : (
            <ul id={`${id}-list`} role="listbox" aria-label="Matching papers" className="max-h-[60dvh] overflow-y-auto py-2">
              {shown.map((r, i) => (
                <li key={r.u} id={`${id}-${i}`} role="option" aria-selected={i === active}>
                  <Link
                    href={r.u}
                    prefetch={false}
                    onMouseEnter={() => setActive(i)}
                    className={cn("flex min-h-14 flex-col justify-center px-5 py-2.5 transition-colors duration-150", i === active ? "bg-white/[0.06]" : "hover:bg-white/[0.06]")}
                  >
                    <span className="text-base font-semibold tabular-nums text-foreground">{r.c}</span>
                    <span className="text-sm leading-snug text-muted-foreground">{r.l}</span>
                  </Link>
                </li>
              ))}
              {!/^\d/.test(q.trim()) && (
                <li>
                  <Link href="/past-papers/search" onClick={() => sendWords("/past-papers/search", q)} className="flex min-h-12 items-center border-t border-hairline px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-white/[0.06]">
                    Search inside the papers for &ldquo;{q.trim()}&rdquo;
                <Chevron />
                  </Link>
                </li>
              )}
              {results.length > shown.length && (
                <li className="px-5 pb-2 pt-1 text-sm text-faint">
                  {results.length - shown.length} more. Add a year or paper number to narrow it.
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
