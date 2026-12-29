"use client";

/**
 * One search for the whole site: type a topic, a syllabus code, a paper code or
 * a plain question. Both lists load the first time the box is used; the rules
 * are in lib/search-match.ts.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { KNOWN_CODES } from "@/lib/known-codes";
import { search } from "@/lib/search-match";
import { keepWords, onWords, sendWords, takeWords } from "@/lib/search-words";
import type { SiteKind } from "@/lib/site-search";
import { loadSearch, todayInPakistan, type SearchData } from "@/lib/site-search-load";

const HEADING: Record<SiteKind | "papers", string> = {
  Article: "Articles",
  "Questions by topic": "Past paper questions by topic",
  "Most repeated topics": "Most repeated topics",
  "Grade thresholds": "Grade thresholds",
  Syllabus: "Syllabus",
  Tool: "Tools",
  Guide: "Guides",
  "Key term": "Key terms",
  "Exam dates": "Exam dates",
  Question: "Questions people ask",
  "Past papers": "Past papers",
  "Worked solution": "Worked solutions",
  Page: "Pages",
  papers: "Single papers",
};
const TRY = ["9609 threshold 2026", "0452 ratios", "inflation", "9708 paper 4", "private candidate"];
const FIRST = 4;

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold";
const row = `flex min-h-14 items-center justify-between gap-4 px-4 py-3 transition-colors duration-150 hover:bg-white/[0.04] focus-visible:-outline-offset-2 ${focus}`;
const quiet = `inline-flex min-h-11 items-center text-left font-semibold text-body underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-ink focus-visible:outline-offset-2 ${focus}`;

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m8 5 5 5-5 5" />
  </svg>
);

export function SiteSearch() {
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchData | null>(null);
  const [failed, setFailed] = useState(false);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const box = useRef<HTMLInputElement>(null);

  // A search can arrive from the menu, a reload or Back (lib/search-words.ts). Only an
  // empty box takes the keyboard, so on a phone it never covers the results.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const first = takeWords("/search");
      if (first) setQ(first);
      else box.current?.focus({ preventScroll: true });
    }, 0);
    const off = onWords(() => {
      setQ(takeWords("/search"));
      setOpenGroups([]);
    });
    return () => {
      window.clearTimeout(t);
      off();
    };
  }, []);

  // Kept a moment after the last key, so a reload brings the search back too.
  const typedYet = useRef(false);
  useEffect(() => {
    if (!typedYet.current) return;
    const t = window.setTimeout(() => keepWords(q), 400);
    return () => window.clearTimeout(t);
  }, [q]);

  const wanted = !!q.trim();
  useEffect(() => {
    if (!wanted || data || failed) return;
    let on = true;
    loadSearch().then((d) => {
      if (!on) return;
      if (d) setData(d);
      else setFailed(true);
    });
    return () => {
      on = false;
    };
  }, [wanted, data, failed]);

  const type = (next: string) => {
    typedYet.current = true;
    setQ(next);
    setOpenGroups([]);
  };
  /** Leaving for a result keeps the search on this device, never in the address, so Back returns to it. */
  const keep = () => keepWords(q);

  const found = useMemo(() => (data && q.trim() ? search(data.site, data.papers, q, todayInPakistan()) : null), [data, q]);
  const groups = useMemo(
    () =>
      (found?.order ?? []).map((k) => ({
        k,
        rows:
          k === "papers"
            ? found!.papers.map((r) => ({ u: r.u, t: r.c, s: r.l }))
            : found!.hits.filter((h) => h.r.k === k).map((h) => ({ u: h.r.u, t: h.r.t, s: h.r.s })),
      })),
    [found],
  );
  const total = groups.reduce((n, g) => n + g.rows.length, 0) + (found?.best ? 1 : 0);
  const typed = q.trim();
  const inside = typed.length > 2 && !/\d{4}/.test(typed);
  const insideLink = (
    <Link
      href="/past-papers/search"
      prefetch={false}
      onClick={() => {
        keep();
        sendWords("/past-papers/search", typed);
      }}
      className={`text-base ${quiet}`}
    >
      Look inside every past paper for &ldquo;{typed}&rdquo;
    </Link>
  );

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search the site</span>
        <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-faint">
          <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="m14 14 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          ref={box}
          type="search"
          value={q}
          enterKeyHint="search"
          autoComplete="off"
          onChange={(e) => type(e.target.value)}
          // The results are already there: Search on a phone's keyboard puts the keyboard away.
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder="A topic or a paper code"
          className={`min-h-14 w-full rounded-full border border-hairline-strong bg-card pl-12 pr-5 text-lg text-ink placeholder:text-faint focus-visible:outline-offset-2 ${focus}`}
        />
      </label>

      {!typed && (
        <div className="mt-6">
          <p className="text-sm font-semibold text-muted-foreground">Try</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {TRY.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => type(t)}
                className={`inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-4 text-sm font-semibold text-body transition-colors duration-150 hover:border-white/25 hover:text-ink focus-visible:outline-offset-2 ${focus}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div aria-live="polite">
        {typed && !data && !failed && <p className="mt-6 text-base text-faint">Searching</p>}
        {typed && failed && (
          <div className="mt-6 text-base text-muted-foreground">
            <p>Search could not load. Check your connection.</p>
            <button type="button" onClick={() => setFailed(false)} className={quiet}>
              Try again
            </button>
          </div>
        )}
        {found && total > 0 && !found.closest && <p className="sr-only">{total === 1 ? "1 result" : `${total} results`}</p>}
        {found && total > 0 && found.closest && <p className="mt-6 text-base text-muted-foreground">Nothing for all of that. Closest:</p>}
        {found && total === 0 && <p className="mt-6 text-lg text-foreground">Nothing found for &ldquo;{typed}&rdquo;.</p>}
      </div>

      {found && total === 0 && (
        <div className="mt-1">
          {inside && insideLink}
          <p className="mt-6 text-base font-semibold text-foreground">Or open the past papers for your subject</p>
          <ul className="mt-2 sm:columns-2">
            {KNOWN_CODES.map((c) => (
              <li key={c.code}>
                <Link prefetch={false} href={`/past-papers/${c.papers}`} className={`tabular-nums ${quiet}`}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {found?.best && (
        <Link href={found.best.r.u} prefetch={false} onClick={keep} className={`group mt-7 flex items-center justify-between gap-4 rounded-card focus-visible:outline-offset-4 ${focus}`}>
          <span className="min-w-0">
            <span className="block text-base text-muted-foreground transition-colors duration-150 group-hover:text-foreground">{found.best.r.t}</span>
            <span className="mt-1.5 block text-pretty text-xl font-semibold leading-snug tabular-nums text-ink">{found.best.answer}</span>
          </span>
          <Chevron />
        </Link>
      )}

      {groups.map((g) => {
        const all = openGroups.includes(g.k);
        return (
          <section key={g.k} className="mt-8" aria-label={HEADING[g.k]}>
            <h2 className="text-sm font-semibold text-muted-foreground">{HEADING[g.k]}</h2>
            <ul className="mt-3 divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-card">
              {(all ? g.rows : g.rows.slice(0, FIRST)).map((r) => (
                <li key={r.u}>
                  <Link href={r.u} prefetch={false} onClick={keep} className={row}>
                    <span className="min-w-0">
                      <span className="block text-base font-semibold leading-snug tabular-nums text-ink">{r.t}</span>
                      <span className="mt-0.5 block text-sm text-faint">{r.s}</span>
                    </span>
                    <Chevron />
                  </Link>
                </li>
              ))}
            </ul>
            {!all && g.rows.length > FIRST && (
              <button type="button" onClick={() => setOpenGroups((x) => [...x, g.k])} className={`mt-1 text-base ${quiet}`}>
                Show all {g.rows.length}
                <span className="sr-only"> in {HEADING[g.k]}</span>
              </button>
            )}
          </section>
        );
      })}

      {found && total > 0 && inside && <div className="mt-8">{insideLink}</div>}
    </div>
  );
}
