"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Qualification } from "@/lib/grade-thresholds";
import { costliestPaper, gradeFor, markProblem, oneGrade, seriesParam, shownGrade, totalOf, type ResultData } from "@/lib/my-result";

/**
 * One student's own table: level, exam and variant give the exact marks each
 * grade needed, and typed marks give the grade, the gap and the paper that cost
 * the most. Marks stay on the screen: they are never kept, sent or put in the address.
 */
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const link = `font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current ${focus}`;
const field = `h-12 w-full rounded-field border border-hairline-strong bg-band-c px-4 text-base tabular-nums text-foreground outline-none focus:border-gold-border ${focus}`;

/** One row of choices. Used here and on /results-day. */
export function Chips<T extends string>({ legend, options, value, onChange, cols }: { legend: string; /** Even columns on a phone, so no choice is left alone on a line. */ cols?: "grid-cols-2" | "grid-cols-3"; options: Array<{ value: T; label: string; say?: string }>; value: T | null; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="text-base font-semibold text-foreground">{legend}</legend>
      <div className={`mt-3 gap-2 ${cols ? `grid ${cols} sm:flex` : "flex flex-wrap"}`}>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex min-h-12 min-w-14 cursor-pointer items-center justify-center rounded-full border border-hairline-strong ${cols ? "px-2 sm:px-5" : "px-5"} text-base font-semibold tabular-nums text-muted-foreground transition-colors duration-150 hover:text-foreground has-[:checked]:border-white/25 has-[:checked]:bg-white/[0.1] has-[:checked]:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold`}
          >
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} aria-label={o.say} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const marksWord = (n: number) => `${n} ${n === 1 ? "mark" : "marks"}`;

export function YourResult({
  data,
  level: fixedLevel,
  series: firstSeries,
  remember,
  remarkSeries,
  after,
}: {
  data: ResultData;
  /** The level is already chosen elsewhere, so it is not asked again. */
  level?: Qualification;
  /** The exam to open on. Default: the newest held. */
  series?: string;
  /** Keep the exam and variant in the address, so the page can be shared or come back to. */
  remember?: boolean;
  /** The series whose results can still be sent for a remark. */
  remarkSeries?: string | null;
  /** A line under the result. `short` is the marks missing for the next grade, null at the top grade. */
  after?: (short: number | null, series: string) => ReactNode;
}) {
  const uid = useId();
  const [q, setQ] = useState<Qualification>(fixedLevel ?? data.levels[0].q);
  const [name, setName] = useState(firstSeries ?? "");
  const [picked, setPicked] = useState<string | null>(null);
  const [byTotal, setByTotal] = useState(false);
  const [typed, setTyped] = useState<{ marks: string[]; total: string }>({ marks: [], total: "" });
  // The grade is worked out a moment after the last key, so "3" on the way to "31" never flashes a wrong one.
  const [settled, setSettled] = useState(typed);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const level = data.levels.find((l) => l.q === q) ?? data.levels[0];
  const series = level.series.find((s) => s.name === name) ?? level.series[0];
  const variant = series.variants.length === 1 ? series.variants[0] : (series.variants.find((v) => v.v === picked) ?? null);

  // A shared address opens on the same table. Read after the page loads: the server never sees it.
  useEffect(() => {
    if (!remember) return;
    const t = setTimeout(() => {
      const from = new URLSearchParams(window.location.search);
      const wanted = data.levels.find((l) => seriesParam(l.q) === from.get("level")) ?? data.levels[0];
      const s = wanted.series.find((x) => seriesParam(x.name) === from.get("series"));
      if (!s) return;
      setQ(wanted.q);
      setName(s.name);
      if (s.variants.some((x) => x.v === from.get("v"))) setPicked(from.get("v"));
    }, 0);
    return () => clearTimeout(t);
  }, [remember, data]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const keep = (nextQ: Qualification, nextName: string, nextV: string | null) => {
    if (!remember) return;
    const l = data.levels.find((x) => x.q === nextQ) ?? data.levels[0];
    const s = l.series.find((x) => x.name === nextName) ?? l.series[0];
    const v = s.variants.length === 1 ? s.variants[0].v : s.variants.find((x) => x.v === nextV)?.v;
    const to = new URLSearchParams(window.location.search);
    if (data.levels.length > 1) to.set("level", seriesParam(l.q));
    to.set("series", seriesParam(s.name));
    if (v) to.set("v", v);
    else to.delete("v");
    window.history.replaceState(null, "", `${window.location.pathname}?${to}${window.location.hash}`);
  };

  const type = (next: typeof typed) => {
    setTyped(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSettled(next), 350);
  };

  const g = (x: string) => shownGrade(level.q, x);

  // What the typed marks come to, once every box holds a real mark.
  const max = variant?.max ?? level.max;
  const marks = level.papers.map((_, i) => settled.marks[i] ?? "");
  const ready = byTotal ? settled.total !== "" && !markProblem(settled.total, max) : marks.every((m, i) => m !== "" && !markProblem(m, level.papers[i]));
  const total = !ready ? null : byTotal ? Number(settled.total) : totalOf(level, marks.map(Number));
  const mine = variant && total !== null ? gradeFor(variant.grades, total) : null;
  const costly = variant && mine?.up && !byTotal ? costliestPaper(level, series, variant, marks.map(Number), mine.up.grade) : null;
  const scaled = level.factors.some((f) => f !== 1);

  return (
    <div>
      <div className="space-y-7">
        {!fixedLevel && data.levels.length > 1 && (
          <Chips
            legend="Which level?"
            options={[...data.levels].reverse().map((l) => ({ value: l.q, label: l.q }))}
            value={level.q}
            onChange={(v) => {
              // The other level has other papers, so its boxes start empty.
              clearTimeout(timer.current);
              const none = { marks: [], total: "" };
              setQ(v);
              setTyped(none);
              setSettled(none);
              keep(v, series.name, picked);
            }}
          />
        )}

        <div>
          <label htmlFor={`${uid}-exam`} className="text-base font-semibold text-foreground">
            Which exam?
          </label>
          <span className="relative mt-3 block max-w-xs">
            <select
              id={`${uid}-exam`}
              value={series.name}
              onChange={(e) => {
                setName(e.target.value);
                keep(level.q, e.target.value, picked);
              }}
              className={`${field} cursor-pointer appearance-none pr-11 font-semibold`}
            >
              {level.series.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
            <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </span>
        </div>

        {series.variants.length > 1 && (
          <div>
            <Chips
              legend="Which variant?"
              options={series.variants.map((v) => ({ value: v.v, label: v.v, say: `Variant ${v.v}` }))}
              value={variant?.v ?? null}
              onChange={(v) => {
                setPicked(v);
                keep(level.q, series.name, v);
              }}
            />
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">It is the second digit of your paper code. Paper 12 is variant 2.</p>
          </div>
        )}
      </div>

      {!variant ? (
        <p className="mt-8 text-lg text-body">Pick your variant to see its marks.</p>
      ) : (
        <div className="mt-10">
          <h3 className="text-xl font-bold tabular-nums text-foreground">
            {series.name}, variant {variant.v}, out of {variant.max}
          </h3>
          <dl className="mt-5 grid grid-cols-4 gap-x-2 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
            {variant.grades.map(([grade, min]) => {
              const got = mine?.grade === grade;
              return (
                <div key={grade}>
                  <dt className={`text-base font-semibold transition-colors duration-200 ${got ? "text-gold" : "text-muted-foreground"}`}>{g(grade)}</dt>
                  <dd className={`mt-0.5 text-xl font-semibold tabular-nums transition-colors duration-200 ${got ? "text-gold" : "text-foreground"}`}>{min}</dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground">
            The lowest total for each grade.{" "}
            <a href={series.source} rel="noopener" className={link}>
              Official table (PDF)
            </a>
          </p>

          {level.q === "A Level" && (
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
              This is for all four papers in one series. If you carried your AS forward, your row can be different. Check the official table.
            </p>
          )}

          {variant.papers.length > 0 && (
            <>
              <h3 className="mt-10 text-xl font-bold text-foreground">On each paper</h3>
              <ul className="mt-4 space-y-4">
                {variant.papers.map((p) => (
                  <li key={p.pv} className="sm:flex sm:items-baseline sm:gap-8">
                    <p className="text-base tabular-nums text-muted-foreground sm:w-48">
                      <span className="font-semibold text-foreground">Paper {p.pv}</span>, out of {level.papers[Number(p.pv[0]) - 1]}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-base tabular-nums sm:mt-0 sm:gap-x-6">
                      {p.mins.map((min, i) =>
                        min === null ? null : (
                          <span key={series.letters[i]} className="whitespace-nowrap">
                            <span className="text-muted-foreground">{g(series.letters[i])}</span> <span className="font-semibold text-foreground">{min}</span>
                          </span>
                        ),
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 className="mt-10 text-xl font-bold text-foreground">Have your marks?</h3>
          {scaled && (
            <p className="mt-2 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
              {byTotal
                ? "Use the weighted total. Your papers do not count equally, so it is not your marks added up."
                : "Type the marks as they are. Your papers do not count equally, so I do that sum for you."}
            </p>
          )}
          <div className="mt-4 grid max-w-xl grid-cols-2 gap-4">
            {(byTotal ? [max] : level.papers).map((out, i) => {
              const id = `${uid}-${byTotal ? "t" : i}`;
              const value = byTotal ? typed.total : (typed.marks[i] ?? "");
              const problem = markProblem(value, out, byTotal ? "The total" : "This paper");
              return (
                <div key={id} className={byTotal ? "col-span-2 sm:col-span-1" : undefined}>
                  <label htmlFor={id} className="block text-base tabular-nums text-muted-foreground">
                    {byTotal ? "Total" : `Paper ${i + 1}`}, out of {out}
                  </label>
                  <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={out}
                    step={1}
                    autoComplete="off"
                    value={value}
                    onChange={(e) => {
                      const v = e.target.value;
                      type(byTotal ? { ...typed, total: v } : { ...typed, marks: level.papers.map((_, j) => (j === i ? v : (typed.marks[j] ?? ""))) });
                    }}
                    aria-invalid={!!problem}
                    aria-describedby={problem ? `${id}-problem` : undefined}
                    className={`${field} mt-2`}
                  />
                  {problem && (
                    <p id={`${id}-problem`} className="mt-2 text-sm text-error-x">
                      {problem}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => setByTotal((x) => !x)} className={`mt-2 inline-flex min-h-11 items-center text-base ${link}`}>
            {byTotal ? "I have my marks for each paper" : "I only have my total"}
          </button>

          <div aria-live="polite">
            {mine && (
              <div className="mt-6">
                <p className="text-2xl font-bold leading-snug tabular-nums text-foreground">
                  {total} out of {max}. {mine.grade ? `That is ${oneGrade(level.q, mine.grade)}.` : "That is below the lowest grade."}
                </p>
                <p className="mt-2 text-lg tabular-nums leading-relaxed text-body">
                  {mine.up ? `${marksWord(mine.up.short)} below ${oneGrade(level.q, mine.up.grade)}.` : "That is the top grade."}
                </p>
                {costly && (
                  <div className="mt-5 text-lg leading-relaxed text-body">
                    <p>
                      Most marks to win back: Paper {costly.num}. You got {costly.mark}, and {oneGrade(level.q, costly.grade)} on that paper started at {costly.min}.
                    </p>
                    <ul className="mt-1 flex flex-col items-start text-base sm:flex-row sm:gap-8">
                      {costly.page && (
                        <li>
                          <Link href={`${series.base}-paper-${costly.pv}`} prefetch={false} className={`inline-flex min-h-11 items-center ${link}`}>
                            Open this paper and its mark scheme
                          </Link>
                        </li>
                      )}
                      <li>
                        <Link href={`${data.hub}/paper-${costly.num}`} prefetch={false} className={`inline-flex min-h-11 items-center ${link}`}>
                          All Paper {costly.num} past papers
                        </Link>
                      </li>
                    </ul>
                  </div>
                )}
                {after?.(mine.up?.short ?? null, series.name)}
                {!after && remarkSeries === series.name && mine.up && mine.up.short <= 3 && (
                  <p className="mt-4 text-lg leading-relaxed text-body">
                    Very close.{" "}
                    <Link href="/blog/cambridge-remark-review-of-marking-is-it-worth-it" prefetch={false} className={link}>
                      Read this before you ask for a remark
                    </Link>
                    .
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
