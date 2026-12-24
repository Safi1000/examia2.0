"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useProgress } from "./progress";
import { directPaperPdf } from "@/lib/paper-files";

export interface BrowserPaper {
  key: string;
  href: string;
  num: string;
  pv: string;
  title: string | null;
  minutes: number | null;
  marks: number | null;
  mcq: boolean;
  insert: boolean;
}
export interface BrowserSeries {
  id: string;
  label: string;
  /** The page for this whole series. */
  href: string;
  year: number;
  s: "m" | "s" | "w";
  er: string | null;
  gt: string | null;
  papers: BrowserPaper[];
}

const SERIES = [
  { id: "m", label: "Feb/March" },
  { id: "s", label: "May/June" },
  { id: "w", label: "Oct/Nov" },
] as const;


/** One row of choices: tap one, it lights up. "All" is always first, so there is nothing to clear. */
function Toggle<T extends string | number>({ label, value, set, options }: { label: string; value: T | null; set: (v: T | null) => void; options: Array<{ v: T; label: string; say?: string }> }) {
  const chip =
    "min-h-10 min-w-11 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold tabular-nums transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
  const on = "bg-white/[0.09] text-foreground";
  const off = "text-muted-foreground hover:bg-white/5 hover:text-foreground";
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="pl-1 text-xs font-semibold text-faint">{label}</span>
      <div role="group" aria-label={label} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-white/[0.05] p-1 [scrollbar-width:none]">
        <button type="button" aria-pressed={value == null} onClick={() => set(null)} className={cn(chip, value == null ? on : off)}>
          All
        </button>
        {options.map((o) => (
          <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => set(o.v)} title={o.say} aria-label={o.say} className={cn(chip, value === o.v ? on : off)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const time = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

/**
 * All the papers for one syllabus with three toggles (paper, session, year).
 * Every paper is in the page's HTML (so search engines see every link); the
 * filters only hide rows. The choice is kept in the address, so a filtered
 * list can be shared.
 */
export function SyllabusBrowser({ series, papers }: { series: BrowserSeries[]; papers: Array<{ num: string; title: string | null }> }) {
  const [paper, setPaper] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [ser, setSer] = useState<string | null>(null);
  const { done } = useProgress();
  const [read, setRead] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // Only values this syllabus has: an old link (?paper=5, ?year=2019) would otherwise show an empty list with a blank toggle.
    const p = q.get("paper");
    const y = Number(q.get("year"));
    const sr = q.get("series");
    /* eslint-disable react-hooks/set-state-in-effect */
    if (p && papers.some((x) => x.num === p)) setPaper(p);
    if (y && series.some((x) => x.year === y)) setYear(y);
    if (sr && SERIES.some((x) => x.id === sr)) setSer(sr);
    setRead(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [papers, series]);

  // Waits for the read above, so the first pass doesn't wipe a shared link's filters; keeps other parameters (campaign tags) as they are.
  useEffect(() => {
    if (!read) return;
    const q = new URLSearchParams(window.location.search);
    for (const [k, v] of [["paper", paper], ["year", year ? String(year) : null], ["series", ser]] as const) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    if (s === window.location.search.slice(1)) return;
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [read, paper, year, ser]);

  const years = useMemo(() => [...new Set(series.map((s) => s.year))], [series]);
  const shown = series
    .filter((s) => (!year || s.year === year) && (!ser || s.s === ser))
    .map((s) => ({ ...s, papers: s.papers.filter((p) => (!paper || p.num === paper)) }))
    .filter((s) => s.papers.length);
  const count = shown.reduce((n, s) => n + s.papers.length, 0);
  const filtered = !!(paper || year || ser);

  return (
    <div>
      <div className="flex flex-wrap gap-x-7 gap-y-4">
        <Toggle label="Paper" value={paper} set={setPaper} options={papers.map((p) => ({ v: p.num, label: p.num, say: `Paper ${p.num}${p.title ? `, ${p.title}` : ""}` }))} />
        <Toggle label="Session" value={ser} set={setSer} options={SERIES.map((x) => ({ v: x.id as string, label: x.label }))} />
        <Toggle label="Year" value={year} set={setYear} options={years.map((y) => ({ v: y, label: String(y) }))} />
      </div>

      <p className="mt-6 flex min-h-11 items-center text-sm text-muted-foreground" aria-live="polite">
        {filtered ? `${count} ${count === 1 ? "paper" : "papers"}` : "Every paper, newest first"}
      </p>

      <div className="space-y-10">
        {shown.map((s) => (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-hairline pb-3">
              <h2 id={`s-${s.id}`} className="text-xl font-bold text-foreground md:text-2xl">
                <Link prefetch={false} href={s.href} className="underline decoration-transparent underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                  {s.label}
                </Link>
              </h2>
              <p className="-ml-3 flex gap-1 text-sm sm:-mr-3 sm:ml-0">
                {s.er && (
                  <a href={directPaperPdf(s.er)} target="_blank" rel="noopener nofollow" className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground">
                    Examiner report
                  </a>
                )}
                {s.gt && (
                  <a href={directPaperPdf(s.gt)} target="_blank" rel="noopener nofollow" className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground">
                    Grade thresholds
                  </a>
                )}
              </p>
            </div>
            <ul className="pc-surface mt-3 divide-y divide-hairline overflow-hidden rounded-card">
              {s.papers.map((p) => {
                const d = done[p.key];
                return (
                  <li key={p.key}>
                    <Link prefetch={false}
                      href={p.href}
                      className={cn(
                        "row-link group flex min-h-16 items-center gap-4 px-4 py-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold sm:px-5",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-field tabular-nums",
                          d ? "bg-success-soft text-success" : "bg-card-raised text-foreground",
                        )}
                      >
                        <span className="text-lg font-bold leading-none">{p.pv}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold leading-snug text-foreground">
                          Paper {p.num}
                          {p.title ? `, ${p.title}` : ""}
                        </span>
                        <span className="mt-0.5 block text-sm tabular-nums text-muted-foreground">
                          {p.pv.length > 1 ? `Variant ${p.pv.slice(-1)}` : ""}
                          {p.minutes ? `, ${time(p.minutes)}` : ""}
                          {p.marks ? `, ${p.marks} marks` : ""}
                        </span>
                        {d ? (
                          <span className="mt-1 block text-sm font-semibold tabular-nums text-success">
                            Done{d.s != null && d.m ? `: ${d.s}/${d.m}` : ""}
                            {d.g ? `, grade ${d.g}` : ""}
                          </span>
                        ) : null}
                      </span>
                      <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m8 5 5 5-5 5" />
                      </svg>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!shown.length && <p className="pc-surface rounded-tile p-5 text-base text-muted-foreground">No papers for that mix. Try another year or series.</p>}
      </div>
    </div>
  );
}
