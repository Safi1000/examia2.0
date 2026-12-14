"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, EmptyState, Icon, Select, buttonClasses } from "@/components/ui";

export type LibPaper = { href: string; year: number; series: string; label: string; ms: boolean; insert: boolean };
export type LibSyllabus = { slug: string; name: string; level: string; papers: LibPaper[] };

const PICK_KEY = "ht-admin-papers";

/**
 * The console's past paper shelf: a subject, a year, then every paper of that
 * year with one tap to its question paper, mark scheme or insert. For staff
 * (the assistant) as much as for Hamza: the same papers students see, so
 * nothing private is shown.
 */
export function PapersLibrary({ syllabi }: { syllabi: LibSyllabus[] }) {
  const [slug, setSlug] = useState(syllabi[0]?.slug ?? "");
  const [year, setYear] = useState<number | null>(null);

  // The last subject and year picked, so the next visit opens where she left off.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PICK_KEY) ?? "null") as { slug?: string; year?: number } | null;
      /* eslint-disable react-hooks/set-state-in-effect */
      if (saved?.slug && syllabi.some((s) => s.slug === saved.slug)) setSlug(saved.slug);
      if (saved?.year) setYear(saved.year);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, [syllabi]);

  const syl = syllabi.find((s) => s.slug === slug) ?? syllabi[0];
  const years = useMemo(() => [...new Set((syl?.papers ?? []).map((p) => p.year))].sort((a, b) => b - a), [syl]);
  const shownYear = year && years.includes(year) ? year : years[0];
  const remember = (s: string, y: number | null) => {
    try {
      localStorage.setItem(PICK_KEY, JSON.stringify({ slug: s, year: y }));
    } catch {}
  };

  // One year, grouped by series in the order Cambridge sits them through the year.
  const groups = useMemo(() => {
    const order = ["February/March", "May/June", "October/November"];
    const inYear = (syl?.papers ?? []).filter((p) => p.year === shownYear);
    return order.map((series) => ({ series, papers: inYear.filter((p) => p.series === series) })).filter((g) => g.papers.length);
  }, [syl, shownYear]);

  const link = buttonClasses({ variant: "secondary", size: "sm" });

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader title="Past papers" subtitle="Every question paper with its mark scheme. Each one opens in a new tab." />

      <div className="mb-6 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:max-w-2xl">
        <Select
          label="Subject"
          value={syl?.slug ?? ""}
          onChange={(e) => {
            setSlug(e.target.value);
            setYear(null);
            remember(e.target.value, null);
          }}
        >
          {["O Level", "IGCSE", "AS and A Level"].map((level) => (
            <optgroup key={level} label={level}>
              {syllabi.filter((s) => s.level === level).map((s) => (
                <option key={s.slug} value={s.slug}>{s.name}</option>
              ))}
            </optgroup>
          ))}
        </Select>
        <Select
          label="Year"
          value={shownYear ?? ""}
          onChange={(e) => {
            const y = Number(e.target.value);
            setYear(y);
            remember(syl?.slug ?? "", y);
          }}
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </Select>
      </div>

      {groups.length === 0 ? (
        <EmptyState icon={<Icon.Doc />} title="No papers here yet" message="Pick another subject or year." />
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((g) => (
            <section key={g.series} aria-label={`${g.series} ${shownYear}`}>
              <h2 className="mb-3 text-base font-semibold tracking-[-0.01em] text-ink">{g.series} {shownYear}</h2>
              <Card className="divide-y divide-hairline overflow-hidden p-0">
                {g.papers.map((p) => (
                  <div key={p.href} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                    <p className="min-w-0 text-sm font-medium text-ink">{p.label}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a className={link} href={p.href} target="_blank" rel="noopener">Question paper</a>
                      {p.ms && (
                        <a className={link} href={`${p.href}?doc=ms`} target="_blank" rel="noopener">Mark scheme</a>
                      )}
                      {p.insert && (
                        <a className={link} href={`${p.href}?doc=in`} target="_blank" rel="noopener">Insert</a>
                      )}
                    </div>
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
