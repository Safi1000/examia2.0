"use client";

import Link from "next/link";
import { useState } from "react";
import type { Qualification } from "@/lib/grade-thresholds";
import type { ResultData } from "@/lib/my-result";
import { Chips, YourResult } from "./YourResult";

type Subject = "Accounting" | "Business" | "Economics";

export interface ResultsCheckProps {
  /** The series this results day is about: "November 2026". */
  series: string;
  subjects: Array<{ name: Subject; codes: Record<Qualification, string> }>;
  levels: Array<{ q: Qualification; /** Cambridge's own list of tables. */ list: string; /** "Thursday 14 January 2027" while its results are still to come. */ comes: string | null }>;
  /** A November result can still be sent for a remark. */
  remarkOpen: boolean;
  /** Syllabus code to my estimate for this series, for as long as its table is not here. */
  estimates: Record<string, string>;
}

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const link = `font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current ${focus}`;

/**
 * "How close were you?" on results day: subject, level, then the student's own
 * table. One syllabus's numbers are fetched once a level is picked. When the new
 * table is not held, it says so and never passes an older one off as it.
 */
export function ResultsCheck({ series, subjects, levels, remarkOpen, estimates }: ResultsCheckProps) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [q, setQ] = useState<Qualification | null>(null);
  const [held, setHeld] = useState<Record<string, ResultData>>({});
  const [failed, setFailed] = useState(false);
  const [older, setOlder] = useState(false);

  const codeFor = (s: Subject | null, l: Qualification | null) => (s && l ? (subjects.find((x) => x.name === s)?.codes[l] ?? null) : null);
  const pick = (s: Subject | null, l: Qualification | null) => {
    setSubject(s);
    setQ(l);
    setOlder(false);
    const code = codeFor(s, l);
    if (!code || held[code]) return;
    setFailed(false);
    fetch(`/grade-thresholds/data/${code}`)
      .then((r) => (r.ok ? (r.json() as Promise<ResultData>) : Promise.reject(new Error("not found"))))
      .then((d) => setHeld((h) => ({ ...h, [code]: d })))
      .catch(() => setFailed(true));
  };

  const code = codeFor(subject, q);
  const data = code ? held[code] : undefined;
  const level = levels.find((l) => l.q === q);
  const mine = data?.levels.find((l) => l.q === q);
  const has = !!mine?.series.some((s) => s.name === series);
  const newest = mine?.series[0]?.name;

  return (
    <div className="space-y-7">
      <Chips cols="grid-cols-3" legend="Which subject?" options={subjects.map((s) => ({ value: s.name, label: s.name }))} value={subject} onChange={(s) => pick(s, q)} />
      <Chips cols="grid-cols-2" legend="Which level?" options={levels.map((l) => ({ value: l.q, label: l.q }))} value={q} onChange={(l) => pick(subject, l)} />

      <div aria-live="polite">
        {code && !data && !failed && <p>Getting the marks for {code}.</p>}
        {code && !data && failed && (
          <p>
            The marks did not load.{" "}
            <button type="button" onClick={() => pick(subject, q)} className={`min-h-11 ${link}`}>
              Try again
            </button>
          </p>
        )}
        {data && !has && !older && (
          <>
            <p>
              {level?.comes ? (
                <>
                  {q} results come out on {level.comes}.
                </>
              ) : (
                <>
                  The {series} table for {code} is not here yet. Look on{" "}
                  <a href={level?.list} rel="noopener" target="_blank" className={link}>
                    Cambridge&apos;s list
                  </a>
                  .
                </>
              )}
            </p>
            {code && estimates[code] && (
              <p className="mt-2">
                <Link prefetch={false} href={estimates[code]} className={`inline-flex min-h-11 items-center ${link}`}>
                  See my estimate for each paper
                </Link>
              </p>
            )}
            {newest && (
              <button type="button" onClick={() => setOlder(true)} className={`mt-2 inline-flex min-h-11 items-center text-left ${link}`}>
                You can still see how {newest} went
              </button>
            )}
          </>
        )}
      </div>

      {data && q && (has || older) && (
        <YourResult
          key={`${code}-${q}`}
          data={data}
          level={q}
          series={has ? series : newest}
          after={(short, exam) =>
            exam !== series ? (
              <p className="mt-4">This is an older exam. The marks needed change every time, so use the {series} table for your result.</p>
            ) : short === null ? (
              <p className="mt-4 text-body">Well done. That one is finished.</p>
            ) : (
              <p className="mt-4 text-body">
                Read{" "}
                {short <= 3 && remarkOpen ? (
                  <a href="#remark" className={link}>
                    &ldquo;Ask for a remark&rdquo;
                  </a>
                ) : (
                  <a href="#again" className={link}>
                    &ldquo;Sit again&rdquo;
                  </a>
                )}{" "}
                first.
              </p>
            )
          }
        />
      )}
    </div>
  );
}
