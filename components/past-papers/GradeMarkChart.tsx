"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

export interface ChartPoint {
  /** "32" */
  pv: string;
  /** The grade's minimum mark, and the paper's total. */
  value: number;
  mark: number;
  max: number;
  /** Lowest or highest ever. */
  edge?: "low" | "high";
}

export interface ChartColumn {
  key: string;
  /** "May/June 2025" */
  label: string;
  /** "Jun" */
  month: string;
  year: number;
  points: ChartPoint[];
}

/** Round steps for the scale, so the axis reads in clean numbers. */
function scale(values: number[]) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = [1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 4) ?? 25;
  const min = Math.floor(lo / step) * step;
  const max = Math.max(Math.ceil(hi / step) * step, min + step);
  const ticks: number[] = [];
  for (let v = min; v <= max; v += step) ticks.push(v);
  return { min, max, ticks };
}

/**
 * The top grade's mark in every exam series, oldest on the left. Each series has
 * a dot for every variant; the soft band runs from the lowest variant to the
 * highest, series to series, and the lowest and highest ever are the gold dots.
 * Hover, tap or tab to a series and the line above the chart reads out its marks.
 */
export function GradeMarkChart({ columns, grade, label }: { columns: ChartColumn[]; grade: string; label: string }) {
  const [active, setActive] = useState(columns.length - 1);
  const { min, max, ticks } = scale(columns.flatMap((c) => c.points.map((p) => p.value)));
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  const shown = columns[active] ?? columns.at(-1)!;
  // One label each for the lowest and highest ever: the newest series that holds it.
  const edgeColumn = (edge: "low" | "high") => columns.reduce((found, c, i) => (c.points.some((p) => p.edge === edge) ? i : found), -1);
  const lowAt = edgeColumn("low");
  const highAt = edgeColumn("high");
  const side = (i: number) => (i < 2 ? "left-1/2 -translate-x-2" : i > columns.length - 3 ? "right-1/2 translate-x-2" : "left-1/2 -translate-x-1/2");
  const grid = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };
  // The band's outline in a 100 by 100 box: along each series' highest variant, back along its lowest.
  const y = (v: number) => 100 - ((v - min) / (max - min)) * 100;
  const xs = columns.map((_, i) => ((i + 0.5) / columns.length) * 100);
  const tops = columns.map((c, i) => `${xs[i]},${y(Math.max(...c.points.map((p) => p.value)))}`);
  const bottoms = columns.map((c, i) => `${xs[i]},${y(Math.min(...c.points.map((p) => p.value)))}`);

  return (
    <figure aria-label={label}>
      <p className="flex min-h-[3.25rem] flex-wrap content-start items-baseline gap-x-5 gap-y-1 text-sm tabular-nums text-muted-foreground sm:min-h-7">
        <span className="font-semibold text-foreground">{shown.label}</span>
        {shown.points.map((p) => (
          <span key={p.pv}>
            Paper {p.pv} <span className="font-semibold text-foreground">{p.mark}</span>
          </span>
        ))}
        <span className="text-faint">out of {shown.points[0].max}</span>
      </p>

      <div className="mt-3 grid grid-cols-[2.25rem_minmax(0,1fr)]">
        <div aria-hidden className="relative my-7 h-[200px] md:h-[240px]">
          {ticks.map((v) => (
            <span key={v} className="absolute right-3 translate-y-1/2 text-xs tabular-nums leading-none text-faint" style={{ bottom: at(v) }}>
              {v}
            </span>
          ))}
        </div>
        <div className="relative my-7 h-[200px] md:h-[240px]">
          {ticks.map((v) => (
            <span key={v} aria-hidden className="absolute inset-x-0 h-px bg-hairline" style={{ bottom: at(v) }} />
          ))}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <polygon points={[...tops, ...[...bottoms].reverse()].join(" ")} className="fill-white/[0.07]" />
            <polyline points={tops.join(" ")} fill="none" className="stroke-faint/60" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <polyline points={bottoms.join(" ")} fill="none" className="stroke-faint/60" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="absolute inset-0 grid" style={grid}>
            {columns.map((c, i) => {
              const vals = c.points.map((p) => p.value);
              const lo = Math.min(...vals);
              const hi = Math.max(...vals);
              const on = i === active;
              return (
                <button
                  key={c.key}
                  type="button"
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  aria-pressed={on}
                  aria-label={`${c.label}: ${c.points.map((p) => `Paper ${p.pv} grade ${grade} ${p.mark} out of ${p.max}`).join(", ")}`}
                  className="group relative -my-7 cursor-default rounded-field outline-none transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold"
                >
                  <span aria-hidden className={cn("absolute inset-x-0.5 inset-y-0 rounded-field transition-colors duration-150", on ? "bg-white/[0.04]" : "bg-transparent")} />
                  <span aria-hidden className="absolute inset-x-0 inset-y-7">
                    {c.points.map((p) => (
                      <span
                        key={p.pv}
                        className={cn(
                          "absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-band-a transition-colors duration-150",
                          p.edge ? "z-10 h-3 w-3 bg-gold" : cn("h-2 w-2", on ? "bg-foreground" : "bg-muted-foreground"),
                        )}
                        style={{ bottom: at(p.value) }}
                      />
                    ))}
                    {i === highAt && (
                      <span className={cn("absolute whitespace-nowrap text-xs font-semibold leading-none text-foreground", side(i))} style={{ bottom: `calc(${at(hi)} + 13px)` }}>
                        Highest
                      </span>
                    )}
                    {i === lowAt && (
                      <span className={cn("absolute whitespace-nowrap text-xs font-semibold leading-none text-foreground", side(i))} style={{ top: `calc(${y(lo)}% + 13px)` }}>
                        Lowest
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <span />
        <div aria-hidden className="grid text-xs tabular-nums text-faint" style={grid}>
          {columns.map((c, i) => (
            <span key={c.key} className="relative flex flex-col items-center gap-1 pt-1">
              <span className={cn("hidden leading-none sm:block", i === active && "text-foreground")}>{c.month}</span>
              <span className={cn("h-4 self-start whitespace-nowrap pl-0.5 leading-4 sm:self-center sm:pl-0", columns[i - 1]?.year === c.year && "invisible")}>{c.year}</span>
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
