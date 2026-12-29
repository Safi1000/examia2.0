"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fairMark, type FairPoint } from "@/lib/fair-mark";
import { MistakesRun } from "./MistakesRun";
import { useProgress, type DoneEntry } from "./progress";

export interface ProgressSyllabus {
  code: string;
  short: string;
  level: string;
  slug: string;
  /** Newest first: key, code on the paper, link. */
  papers: Array<{ k: string; c: string; u: string; t: string; /** Multiple choice. */ q?: 1; /** lib/fair-scale.ts, where the paper has one. */ f?: FairPoint[] }>;
}

/** The mark on a normal paper of the same kind, or null when that can't be said for this one. */
function worth(d: DoneEntry, f?: FairPoint[]): number | null {
  if (d.s == null || !d.m || !f || f[f.length - 1][0] !== d.m) return null;
  return fairMark(f, d.s);
}

/** The middle of a set of marks as one percentage, evened out where it can be. `raw` is how many could not be. */
function average(rows: Array<{ d: DoneEntry; f?: FairPoint[] }>) {
  const scored = rows.filter(({ d }) => d.s != null && d.m);
  if (!scored.length) return null;
  const raw = scored.filter(({ d, f }) => worth(d, f) == null).length;
  return { pct: Math.round(scored.reduce((n, { d, f }) => n + ((worth(d, f) ?? d.s!) / d.m!) * 100, 0) / scored.length), raw, fair: scored.length - raw };
}

const card = "pc-surface rounded-card p-5 sm:p-6";

/** Everything a student has done in the library, from this device. */
export function ProgressView({ syllabi, exam }: { syllabi: ProgressSyllabus[]; exam: { name: string; start: string } }) {
  const { done, seen, recent } = useProgress();
  const [trying, setTrying] = useState(false);
  const papersByKey = useMemo(() => new Map(syllabi.flatMap((s) => s.papers.map((p) => [p.k, { c: p.c, u: p.u, mcq: !!p.q, f: p.f }] as const))), [syllabi]);
  const [today, setToday] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(Date.now());
  }, []);
  const days = today ? Math.max(0, Math.ceil((+new Date(`${exam.start}T00:00:00+05:00`) - today) / 86_400_000)) : null;
  const weeks = days != null ? Math.floor(days / 7) : null;
  const doneKeys = Object.keys(done);
  const answered = Object.keys(seen).length;
  const avgAll = average(doneKeys.map((k) => ({ d: done[k], f: papersByKey.get(k)?.f })));

  if (!doneKeys.length && !answered) {
    return (
      <div className={`${card} text-center md:py-12`}>
        <p className="text-xl font-semibold text-foreground">Nothing here yet</p>
        <p className="mx-auto mt-2 max-w-[44ch] text-base leading-relaxed text-muted-foreground">
          Do one paper or ten quick questions. Your marks, your grades and the questions you missed will be here, ready to try again. Saved on this device only, no sign up.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/past-papers/topics" className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Pick a topic
          </Link>
          <Link href="/past-papers" className="inline-flex min-h-12 items-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Find a paper
          </Link>
        </div>
      </div>
    );
  }

  const mine = syllabi
    .map((s) => {
      const papers = s.papers.filter((p) => done[p.k]);
      const avg = average(papers.map((p) => ({ d: done[p.k], f: p.f })))?.pct ?? null;
      const prefix = `${s.code}_`;
      const asked = Object.keys(seen).filter((id) => id.startsWith(prefix)).length;
      const next = s.papers.find((p) => !done[p.k]) ?? null;
      const last = papers.toSorted((a, b) => done[b.k].at - done[a.k].at).slice(0, 5);
      return { s, papers, avg, asked, next, last };
    })
    .filter((x) => x.papers.length || x.asked);

  return (
    <div className="space-y-8">
      <MistakesRun papers={papersByKey} open={trying} setOpen={setTrying} />
      <div hidden={trying} className="space-y-8">
      {days != null && days > 0 && (
        <div className={card}>
          <p className="text-sm font-semibold text-muted-foreground">{exam.name} exams start in</p>
          <p className="mt-1 text-4xl font-bold tabular-nums text-foreground">
            {days} <span className="text-xl font-semibold text-muted-foreground">days</span>
          </p>
          {weeks != null && weeks > 0 && (
            <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
              Two timed papers a week from now is about {weeks * 2} papers per subject before the exams. Do the newest papers last, so they feel closest to the real thing.
            </p>
          )}
        </div>
      )}

      <div>
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Papers done", doneKeys.length],
          ["Questions answered", answered],
          [avgAll?.fair ? "Average on a normal paper" : "Average score", avgAll ? `${avgAll.pct}%` : "none yet"],
        ].map(([l, v]) => (
          <div key={l} className="pc-surface flex flex-col rounded-tile px-4 py-4 md:px-5">
            {/* Two label lines kept on phones, so the three numbers share one baseline. */}
            <dt className="min-h-8 text-xs leading-4 text-muted-foreground md:min-h-0 md:text-sm">{l}</dt>
            <dd className={`mt-1 leading-9 tabular-nums ${v === "none yet" ? "text-base font-semibold text-muted-foreground" : "text-title font-bold text-foreground"}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {avgAll && avgAll.fair > 0 && (
        <details className="group mt-3 text-sm leading-relaxed text-muted-foreground">
          <summary className="cursor-pointer list-none py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
            Some papers are harder than others. This evens them out.{avgAll.raw > 0 && ` ${avgAll.raw === 1 ? "1 paper is counted as it is." : `${avgAll.raw} papers are counted as they are.`}`}{" "}
            <span className="inline-flex min-h-7 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4">How this works</span>
          </summary>
          <p className="max-w-[60ch] pb-1">Cambridge sets lower grade marks when a paper is harder. I compare each paper&apos;s grade marks with the middle one since 2022. It is a guide, not an official mark.</p>
        </details>
      )}
      </div>

      {mine.map(({ s, papers, avg, asked, next, last }) => (
        <section key={s.code} className={card} aria-labelledby={`pg-${s.code}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={`pg-${s.code}`} className="text-xl font-bold text-foreground">
              {s.level === "AS and A Level" ? "A Level" : s.level} {s.short}
            </h2>
            <p className="text-sm tabular-nums text-muted-foreground">
              {papers.length} {papers.length === 1 ? "paper" : "papers"}
              {avg != null ? `, average ${avg}%` : ""}
              {asked ? `, ${asked} questions` : ""}
            </p>
          </div>

          {last.length > 0 && (
            <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
              {last.map((p) => {
                const d = done[p.k];
                const fair = worth(d, p.f);
                return (
                  <li key={p.k}>
                    <Link href={p.u} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                      <span className="text-base font-semibold tabular-nums text-foreground underline-offset-4 group-hover:underline">{p.c}</span>
                      <span className="flex shrink-0 items-center gap-3 text-sm tabular-nums text-muted-foreground">
                        <span className="text-right">
                          <span className="block">{d.s != null && d.m ? `${d.s}/${d.m}` : "Done"}</span>
                          {fair != null && fair !== d.s && <span className="block text-xs text-faint">worth {fair}</span>}
                        </span>
                        {d.g && <span className="inline-block min-w-8 rounded-full bg-white/[0.08] px-2 py-0.5 text-center font-semibold text-foreground">{d.g}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {next && (
              <Link href={next.u} className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                Next paper: <span className="ml-1 tabular-nums">{next.c}</span>
              </Link>
            )}
            <Link href={`/past-papers/${s.slug}/topics`} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground">
              Topics
            </Link>
          </div>
        </section>
      ))}

      {recent.length > 0 && (
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="text-lg font-semibold text-foreground">
            Recently opened
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {recent.map((r) => (
              <li key={r.u}>
                <Link href={r.u} className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-4 text-sm font-semibold tabular-nums text-foreground transition-colors duration-150 hover:border-white/25">
                  {r.c}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-sm text-faint">Saved on this device only. Clearing your browser data clears it.</p>
      </div>
    </div>
  );
}
