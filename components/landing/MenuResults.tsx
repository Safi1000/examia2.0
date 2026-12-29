"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { codeInPath } from "@/lib/my-subjects-list";
import { search } from "@/lib/search-match";
import type { SearchPage } from "@/lib/search-words";
import { loadSearch, todayInPakistan, type SearchData } from "@/lib/site-search-load";

/**
 * The short list under the menu's search box. The full one, in groups, is /search.
 * Loaded the first time the box opens, so no page carries it.
 */
type Row = { u: string; t: string; s: string };

export default function MenuResults({ q, mine, limit, onFollow, onSeek }: { q: string; mine: string | null; limit: number; onFollow: (href: string) => (e: MouseEvent) => void; onSeek: (to: SearchPage) => void }) {
  const [data, setData] = useState<SearchData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (data || failed) return;
    let on = true;
    void loadSearch().then((d) => {
      if (!on) return;
      if (d) setData(d);
      else setFailed(true);
    });
    return () => {
      on = false;
    };
  }, [data, failed]);

  const typed = q.trim();
  const found = useMemo(() => (data && typed ? search(data.site, data.papers, typed, todayInPakistan()) : null), [data, typed]);
  const rows = useMemo(() => {
    if (!found) return [];
    // No subject in the words: their own subject comes first in each group.
    const first = (r: Row) => (mine && !/\d{4}/.test(typed) && codeInPath(r.u) === mine ? 0 : 1);
    const groups = found.order.map((k) =>
      (k === "papers" ? found.papers.map((r) => ({ u: r.u, t: r.c, s: r.l })) : found.hits.filter((h) => h.r.k === k).map((h) => ({ u: h.r.u, t: h.r.t, s: h.r.s })))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => first(a.r) - first(b.r) || a.i - b.i)
        .map((x) => x.r),
    );
    const out: Row[] = found.best ? [{ u: found.best.r.u, t: found.best.answer, s: found.best.r.t }] : [];
    // A few from each group before any group gives more.
    for (let from = 0; out.length < limit && groups.some((g) => g.length > from); from += 2)
      for (const g of groups) for (const r of g.slice(from, from + 2)) if (out.length < limit && !out.some((x) => x.u === r.u)) out.push(r);
    return out;
  }, [found, typed, mine, limit]);

  if (!typed) return null;
  const total = found ? found.hits.length + found.papers.length + (found.best ? 1 : 0) : 0;
  const all = (to: SearchPage, words: string) => (
    <li>
      <button type="button" className="sm-row" onClick={() => onSeek(to)}>
        {words}
      </button>
    </li>
  );
  return (
    <>
      <p aria-live="polite" className={found || failed ? "sr-only" : "sm-note"}>
        {failed ? "Search could not load." : !found ? "Searching" : rows.length ? `${rows.length} results shown` : "Nothing found"}
      </p>
      {failed && (
        <p className="sm-note">
          Search could not load.{" "}
          <button type="button" className="underline underline-offset-4" onClick={() => setFailed(false)}>
            Try again
          </button>
        </p>
      )}
      {found && !rows.length && <p className="sm-note">Nothing found. Try a topic or a paper code.</p>}
      {found && rows.length > 0 && found.closest && <p className="sm-note">Nothing for all of that. Closest:</p>}
      {found && (
        <ul className="sm-hits">
          {rows.map((r) => (
            // The answer itself, when there is one, shows in full.
            <li key={r.u} data-answer={r.u === found.best?.r.u ? "" : undefined}>
              <Link href={r.u} replace prefetch={false} className="sm-hit" onClick={onFollow(r.u)}>
                <b>{r.t}</b>
                <span>{r.s}</span>
              </Link>
            </li>
          ))}
          {total > rows.length ? all("/search", "See every result") : typed.length > 2 && !/\d{4}/.test(typed) && all("/past-papers/search", "Look inside every past paper")}
        </ul>
      )}
    </>
  );
}
