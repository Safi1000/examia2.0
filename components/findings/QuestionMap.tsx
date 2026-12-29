"use client";

import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { PrintButton } from "@/components/tools/PrintButton";
import { cn } from "@/lib/cn";
import { track } from "@/lib/landing";
import type { QuestionMapData } from "@/lib/question-map";
import "./question-map.css";

/**
 * One table, drawn three ways by question-map.css: a grid on a laptop, a list
 * whose topics open on a phone, and black on white A4 when printed. Plain <a>
 * tags with one click handler for the whole table: a map holds hundreds of
 * links, and a Link component each would make a phone work for nothing.
 */

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const CREDIT = "hamzateaches.com, free to copy for your class";
const SERIES_SLUG: Record<string, string> = { m: "feb-march", s: "may-june", w: "oct-nov" };
const SHORT: Record<string, string> = { m: "Feb/Mar", s: "May/June", w: "Oct/Nov" };

interface Ref {
  n: number;
  page: number;
  second: boolean;
  own: boolean;
}
type Group = { pv: string; refs: Ref[] };

function unpack(cell: string | undefined, paper: string, two: boolean): Group[] {
  if (!cell) return [];
  return cell.split(";").flatMap((part) => {
    const [pv, list] = part.split(":");
    if ((paper !== "all" && pv.slice(0, -1) !== paper) || (two && !pv.endsWith("2"))) return [];
    return [
      {
        pv,
        refs: list.split(",").map((r) => {
          const m = /^(\d+)\.(\d+)(\*?)(!?)$/.exec(r)!;
          return { n: Number(m[1]), page: Number(m[2]), second: !!m[3], own: !!m[4] };
        }),
      },
    ];
  });
}

const refHref = (slug: string, series: string, pv: string, r: Ref) => {
  const paper = `/past-papers/${slug}/${SERIES_SLUG[series[0]]}-20${series.slice(1)}-paper-${pv}`;
  return r.own ? `${paper}/question-${r.n}` : r.page > 1 ? `${paper}#qp-${r.page}` : paper;
};
const refText = (r: Ref) => (r.second ? `(Q${r.n})` : `Q${r.n}`);

export function QuestionMap({ data }: { data: QuestionMapData }) {
  const router = useRouter();
  const [paper, setPaper] = useState("all");
  const [two, setTwo] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const topicBase = `/past-papers/${data.slug}/topics`;

  const topics = data.topics.map((t) => ({
    ...t,
    subs: t.subs.map((sub) => {
      const cells = data.series.map((s) => unpack(sub.cells[s.key], paper, two));
      return { ...sub, groups: cells, total: cells.flat().reduce((n, g) => n + g.refs.length, 0) };
    }),
  }));
  // A question under two topics is one question, so only main ones are counted here.
  const shown = topics.flatMap((t) => t.subs.flatMap((s) => s.groups.flat().flatMap((g) => g.refs))).filter((r) => !r.second).length;
  const view = `${paper === "all" ? "All papers" : `Paper ${paper}`}, ${two ? "variant 2 only" : "every variant"}`;

  const toggle = (num: string) =>
    setOpen((was) => {
      const now = new Set(was);
      if (!now.delete(num)) now.add(num);
      return now;
    });

  const follow = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(a.getAttribute("href")!);
  };

  const download = () => {
    track("question_map_download", { syllabus: data.code });
    const rows = [
      ["Topic", "Name", ...data.series.map((s) => s.label)],
      ...topics.flatMap((t) => [
        [t.num, t.name],
        ...t.subs.map((s) => [s.num, s.name, ...(s.empty ? [s.empty] : s.groups.map((gs) => gs.map((g) => `${g.pv} ${g.refs.map(refText).join(" ")}`).join("; ")))]),
      ]),
      [],
      [`${data.code} question map. ${view}. 22 Q3 means Paper 2 variant 2, question 3. Brackets mean the topic is the second one tested.`],
      [CREDIT],
    ];
    // Spreadsheets read 1.10 as the number 1.1, so topic numbers are written as text.
    const csv = rows.map((r) => r.map((c, i) => (i === 0 && /^\d[\d.]*$/.test(c) ? `"=""${c}"""` : `"${c.replaceAll('"', '""')}"`)).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}\r\n`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.code}-question-map.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Above the grid on a laptop, where it would otherwise sit a long scroll away; under the list on a phone.
  const actions = (
    <div className="qm-noprint web-only flex flex-wrap items-center gap-3">
      <PrintButton label="Print this map" what={`question-map-${data.code}`} />
      <button
        type="button"
        onClick={download}
        className={cn("inline-flex min-h-12 items-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-foreground transition-colors duration-150 hover:border-white/25", FOCUS)}
      >
        Download as a spreadsheet
      </button>
    </div>
  );

  return (
    <div className="qm">
      {/* Sits in the page only while the map does, so other pages keep their own paper shape. */}
      <style>{"@media print{@page{size:A4 landscape;margin:9mm}}"}</style>

      <div className="qm-noprint">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Which paper" className="contents">
            {[{ num: "all", label: "All papers" }, ...data.papers.map((p) => ({ num: p.num, label: `Paper ${p.num}` }))].map((p) => (
              <button
                key={p.num}
                type="button"
                aria-pressed={paper === p.num}
                onClick={() => setPaper(p.num)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors duration-150",
                  FOCUS,
                  paper === p.num ? "border-white/[0.16] bg-white/[0.12] text-foreground" : "border-hairline-strong text-muted-foreground hover:border-white/25 hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={two}
            onClick={() => setTwo((v) => !v)}
            className={cn("inline-flex min-h-11 items-center gap-3 rounded-full px-2 text-sm font-semibold text-foreground sm:ml-3", FOCUS)}
          >
            <span aria-hidden className={cn("relative h-6 w-10 rounded-full transition-colors duration-200", two ? "bg-gold" : "bg-white/[0.16]")}>
              <span className={cn("absolute left-1 top-1 h-4 w-4 rounded-full transition-transform duration-200 motion-reduce:transition-none", two ? "translate-x-4 bg-on-brand" : "bg-ink")} />
            </span>
            Variant 2 only
          </button>
        </div>
        <p className="mt-3 max-w-[62ch] text-base leading-relaxed text-muted-foreground">
          <span aria-live="polite">
            <span className="tabular-nums">{shown.toLocaleString("en-GB")}</span> questions shown.
          </span>{" "}
          Variant 2 is the one sat in Pakistan. Turn it off to see every variant.
        </p>
        <div className="mt-6 hidden lg:block">{actions}</div>
      </div>

      <p className="qm-view">
        {view}, {data.from} to {data.to}
      </p>
      <p className="qm-key">
        22 <b>Q3</b> means Paper 2 variant 2, question 3.{" "}
        A question in brackets, <b className="qm-second">(Q3)</b>, tests that topic second.
      </p>

      <table onClick={follow}>
        <caption className="sr-only">
          {data.code} past paper questions by syllabus topic and exam series. {view}.
        </caption>
        <thead>
          <tr>
            <th scope="col">Topic</th>
            {data.series.map((s) => (
              <th key={s.key} scope="col">
                {SHORT[s.key[0]]} <span>20{s.key.slice(1)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tfoot>
          <tr>
            <td colSpan={data.series.length + 1}>
              {data.code} question map. {CREDIT}
            </td>
          </tr>
        </tfoot>
        {topics.map((t) => (
          <tbody key={t.num}>
            <tr className="qm-main">
              <th scope="rowgroup" colSpan={data.series.length + 1}>
                <span>{t.num}</span> {t.name}
              </th>
            </tr>
            {t.subs.map((s) => {
              const on = open.has(s.num) && s.total > 0;
              return (
                <tr key={s.num} className="qm-row" data-open={on || undefined}>
                  <th scope="row">
                    {s.slug ? (
                      <a href={`${topicBase}/${s.slug}`} className="qm-topic">
                        <span>{s.num}</span> {s.name}
                      </a>
                    ) : (
                      <span className="qm-topic" data-plain="">
                        <span>{s.num}</span> {s.name}
                      </span>
                    )}
                    <button type="button" className="qm-toggle" aria-expanded={on} disabled={!s.total} onClick={() => toggle(s.num)}>
                      <span className="qm-num">{s.num}</span>
                      <span className="qm-name">
                        {s.name}
                        {s.empty && <small>{s.empty}</small>}
                      </span>
                      {!s.empty && (
                        <span className="qm-count">
                          {s.total}
                          <span className="sr-only"> {s.total === 1 ? "question" : "questions"}</span>
                        </span>
                      )}
                      {s.total > 0 && (
                        <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m5 8 5 5 5-5" />
                        </svg>
                      )}
                    </button>
                  </th>
                  {s.empty ? (
                    <td colSpan={data.series.length} className="qm-empty">
                      {s.empty}
                    </td>
                  ) : (
                    s.groups.map((gs, i) => (
                      <td key={data.series[i].key} data-when={gs.length ? `${SHORT[data.series[i].key[0]]} 20${data.series[i].key.slice(1)}` : undefined}>
                        {gs.map((g) => (
                          <div key={g.pv}>
                            <span className="qm-pv">{g.pv}</span>
                            <span className="qm-refs">
                              {g.refs.map((r) => (
                                <a
                                  key={r.n}
                                  href={refHref(data.slug, data.series[i].key, g.pv, r)}
                                  className={r.second ? "qm-second" : undefined}
                                  aria-label={`${refText(r)}, paper ${g.pv}, ${data.series[i].label}`}
                                >
                                  {refText(r)}
                                </a>
                              ))}
                            </span>
                          </div>
                        ))}
                      </td>
                    ))
                  )}
                  {on && (
                    <td className="qm-all">
                      <a href={`${topicBase}/${s.slug}`}>See these questions in full</a>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>

      <div className="mt-10 lg:hidden">{actions}</div>
    </div>
  );
}
