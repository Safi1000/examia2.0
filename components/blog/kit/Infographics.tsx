/**
 * Pictures of numbers, marks and dates for the article kit (components/blog/kit).
 * Flat solid shapes in charcoal, gunmetal and gold. Gold always means "look here".
 * Everything is plain HTML or SVG, works with JavaScript off, and says its meaning
 * in words or letters as well as colour. How to use each one: content/blog/README.md.
 */
import type { CSSProperties, ReactNode } from "react";
import { C, Txt } from "./geometry";

const num = "tabular-nums whitespace-nowrap";
const STEEL = "#4d5860";
const SILVER = "#8a939b";

function Frame({ caption, children }: { caption?: ReactNode; children: ReactNode }) {
  return (
    <figure className="mt-7">
      {children}
      {caption ? <figcaption className="mt-3.5 text-[14.5px] leading-relaxed text-muted-foreground">{caption}</figcaption> : null}
    </figure>
  );
}

/* ---------- Marks: one tile for each mark ---------- */

const SKILL = {
  k: { short: "K", name: "Knowledge", bg: STEEL, ink: "#f0ede8" },
  a: { short: "Ap", name: "Application", bg: C.gold, ink: C.onGold },
  n: { short: "An", name: "Analysis", bg: SILVER, ink: C.onGold },
  e: { short: "Ev", name: "Evaluation", bg: "#f0ede8", ink: C.onGold },
  x: { short: "", name: "Any skill", bg: STEEL, ink: "#f0ede8" },
} as const;
type Skill = keyof typeof SKILL;

function Tile({ s, small }: { s: Skill; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center rounded-md font-bold ${small ? "size-6 text-[11px]" : "size-7 text-[12px] sm:size-8 sm:text-[13px]"}`}
      style={{ background: SKILL[s].bg, color: SKILL[s].ink }}
    >
      {SKILL[s].short}
    </span>
  );
}

function SkillKey({ used }: { used: Skill[] }) {
  return (
    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px] text-body">
      {used.map((s) => (
        <span key={s} className="inline-flex items-center gap-2"><Tile s={s} small />{SKILL[s].name}</span>
      ))}
    </p>
  );
}

const inWords = (marks: string) =>
  (Object.keys(SKILL) as Skill[])
    .map((s) => [s, marks.split("").filter((m) => m === s).length] as const)
    .filter(([, c]) => c > 0)
    .map(([s, c]) => `${c} ${SKILL[s].name.toLowerCase()}`)
    .join(", ");

/** rows: [question, marks as letters, optional note]. k knowledge, a application, n analysis, e evaluation. */
export function Marks({ rows, caption }: { rows: Array<[ReactNode, string, ReactNode?]>; caption?: ReactNode }) {
  const all = rows.map((r) => r[1]).join("");
  const used = (Object.keys(SKILL) as Skill[]).filter((s) => all.includes(s) && s !== "x");
  return (
    <Frame caption={caption}>
      <div className="space-y-5">
        {rows.map(([label, marks, note], k) => (
          <div key={k}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-[16px]">
              <span className="font-semibold text-foreground">{label}</span>
              {note ? <span className="text-[14.5px] text-muted-foreground">{note}</span> : null}
            </p>
            <p role="img" aria-label={inWords(marks)} className="mt-2 flex flex-wrap gap-1.5">
              {marks.split("").filter((m): m is Skill => m in SKILL).map((m, i) => <Tile key={i} s={m} />)}
            </p>
          </div>
        ))}
      </div>
      <SkillKey used={used} />
    </Frame>
  );
}

/* ---------- Marked: a full answer with each mark shown where it is earned ---------- */

/** parts: [words, skill letter or ""]. The words read as one answer. */
export function Marked({ title, parts, caption }: { title?: ReactNode; parts: Array<[ReactNode, string?]>; caption?: ReactNode }) {
  const marks = parts.map((p) => p[1] ?? "").join("");
  const used = (Object.keys(SKILL) as Skill[]).filter((s) => marks.includes(s));
  return (
    <Frame caption={caption}>
      <div className="rounded-2xl bg-[#2b2f33] px-5 py-5 sm:px-7 sm:py-6">
        {title ? <p className="mb-4 text-[15px] font-semibold text-muted-foreground">{title}</p> : null}
        <div className="space-y-3.5">
          {parts.map(([words, s], k) => (
            <p key={k} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-3 text-[17px] leading-relaxed">
              <span className="pt-0.5">{s && s in SKILL ? <><Tile s={s as Skill} /><span className="sr-only">{SKILL[s as Skill].name} mark: </span></> : null}</span>
              <span className={s ? "text-foreground" : "text-body"}>{words}</span>
            </p>
          ))}
        </div>
      </div>
      <SkillKey used={used} />
    </Frame>
  );
}

/* ---------- Bars: compare a few numbers ---------- */

/** rows: [label, value, shown text, "g" to pick it out]. line: a value every bar is measured against. */
export function Bars({ rows, max, line, lineLabel, caption }: {
  rows: Array<[ReactNode, number, ReactNode, string?]>; max?: number; line?: number; lineLabel?: ReactNode; caption?: ReactNode;
}) {
  const top = max ?? Math.max(...rows.map((r) => r[1]), line ?? 0);
  return (
    <Frame caption={caption}>
      <div className="space-y-4">
        {rows.map(([label, value, shown, pick], k) => (
          <div key={k}>
            <p className="flex items-baseline justify-between gap-4 text-[15.5px]">
              <span className={pick ? "font-semibold text-foreground" : "text-body"}>{label}</span>
              <span className={`${num} font-semibold ${pick ? "text-gold" : "text-foreground"}`}>{shown}</span>
            </p>
            <div aria-hidden className="relative mt-1.5 h-4 rounded-md bg-[#2b2f33]">
              <span className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${Math.max(1.5, (value / top) * 100)}%`, background: pick ? C.gold : STEEL }} />
              {line != null ? <span className="absolute -inset-y-1 w-[3px] rounded-full" style={{ left: `calc(${(line / top) * 100}% - 1.5px)`, background: "#f0ede8" }} /> : null}
            </div>
          </div>
        ))}
      </div>
      {line != null && lineLabel ? (
        <p className="mt-4 inline-flex items-center gap-2.5 text-[14.5px] text-body"><i aria-hidden className="inline-block h-4 w-[3px] rounded-full bg-[#f0ede8]" />{lineLabel}</p>
      ) : null}
    </Frame>
  );
}

/* ---------- Range: where a line has fallen, session after session ---------- */

/** rows: [label, every value, the value to aim for]. One dot for each value. */
export function Range({ rows, min, max, unit = "%", aim = "Aim", caption }: {
  rows: Array<[ReactNode, number[], number]>; min: number; max: number; unit?: string; aim?: string; caption?: ReactNode;
}) {
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  return (
    <Frame caption={caption}>
      <div className="space-y-8">
        {rows.map(([label, values, goal], k) => (
          <div key={k}>
            <p className="flex items-baseline justify-between gap-4 text-[16px]">
              <span className="font-semibold text-foreground">{label}</span>
              <span className={`${num} text-[15px] font-semibold text-gold`}>{aim} {goal}{unit}</span>
            </p>
            <div role="img" aria-label={`From ${Math.min(...values)}${unit} to ${Math.max(...values)}${unit}`} className="relative mt-3 h-9 rounded-xl bg-[#2b2f33]">
              <span className="absolute inset-y-0 rounded-xl" style={{ left: `${at(Math.min(...values)) - 2}%`, width: `${at(Math.max(...values)) - at(Math.min(...values)) + 4}%`, background: "#39434a" }} />
              {values.map((v, i) => (
                <span key={i} className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${at(v)}%`, background: SILVER }} />
              ))}
              <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${at(goal)}%`, background: C.gold }} />
            </div>
          </div>
        ))}
      </div>
      <p aria-hidden className={`mt-2.5 flex justify-between text-[13px] text-faint ${num}`}><span>{min}{unit}</span><span>{(min + max) / 2}{unit}</span><span>{max}{unit}</span></p>
    </Frame>
  );
}

/* ---------- Dates: what happens when ---------- */

/** items: [date, what, "g" to pick it out]. A column on a phone, a row on a computer. */
export function Dates({ items, caption }: { items: Array<[ReactNode, ReactNode, string?]>; caption?: ReactNode }) {
  return (
    <Frame caption={caption}>
      <ol className="grid gap-3 sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))] sm:gap-2" style={{ "--n": items.length } as CSSProperties}>
        {items.map(([date, what, pick], k) => (
          <li key={k} className="flex items-baseline gap-4 rounded-xl px-4 py-3.5 sm:block sm:px-3.5 sm:py-4" style={{ background: pick ? C.gold : "#2b2f33", color: pick ? C.onGold : undefined }}>
            <span className={`${num} block w-28 shrink-0 text-[16px] font-bold sm:w-auto ${pick ? "" : "text-foreground"}`}>{date}</span>
            <span className={`block text-[15px] leading-snug sm:mt-1.5 sm:text-[14px] ${pick ? "font-medium" : "text-body"}`}>{what}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------- Papers: the shape of an exam paper, before and after ---------- */

/** rows: [name, total shown, parts]. parts: [label, marks, "g"]. Every block is as wide as its marks; leave the label "" on a narrow one and name it in the caption. */
export function Papers({ rows, caption }: { rows: Array<[ReactNode, ReactNode, Array<[ReactNode, number, string?]>]>; caption?: ReactNode }) {
  const widest = Math.max(...rows.map((r) => r[2].reduce((t, p) => t + p[1], 0)));
  return (
    <Frame caption={caption}>
      <div className="space-y-5">
        {rows.map(([name, shown, parts], k) => {
          const sum = parts.reduce((t, p) => t + p[1], 0);
          return (
            <div key={k}>
              <p className="flex items-baseline justify-between gap-4 text-[15.5px]"><span className="font-semibold text-foreground">{name}</span><span className={`${num} text-muted-foreground`}>{shown}</span></p>
              <div className="mt-2 flex gap-1" style={{ width: `${(sum / widest) * 100}%` }}>
                {parts.map(([label, m, pick], i) => (
                  <span key={i} className="flex h-14 min-w-0 flex-col items-center justify-center rounded-lg px-1 text-center text-[12px] font-medium leading-tight sm:text-[13px]" style={{ flex: `${m} 1 0%`, background: pick ? C.gold : STEEL, color: pick ? C.onGold : "#f0ede8" }}>
                    <b className="text-[16px] font-bold tabular-nums">{m}</b>{label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

/* ---------- Decide: one question, two answers ---------- */

type Branch = [when: ReactNode, answer: ReactNode, note?: ReactNode];
export function Decide({ ask, left, right, caption }: { ask: ReactNode; left: Branch; right: Branch; caption?: ReactNode }) {
  return (
    <Frame caption={caption}>
      <p className="mx-auto max-w-[460px] rounded-2xl bg-[#f0ede8] px-5 py-4 text-center text-[17px] font-bold leading-snug text-[#1b1e21]">{ask}</p>
      <svg aria-hidden viewBox="0 0 360 40" preserveAspectRatio="none" className="mx-auto block h-9 w-full max-w-[560px]">
        <path d="M180 0 C180 26 90 14 90 40 M180 0 C180 26 270 14 270 40" fill="none" strokeWidth={5} vectorEffect="non-scaling-stroke" style={{ stroke: STEEL }} />
      </svg>
      <div className="mx-auto grid max-w-[640px] grid-cols-2 gap-2.5 sm:gap-4">
        {[left, right].map(([when, answer, note], k) => (
          <div key={k} className="rounded-2xl px-4 py-4 text-center sm:px-5" style={{ background: k === 0 ? C.gold : "#39434a", color: k === 0 ? C.onGold : "#f0ede8" }}>
            <p className="text-[14px] font-semibold opacity-80">{when}</p>
            <p className="mt-1 text-[18px] font-extrabold leading-tight sm:text-[20px]">{answer}</p>
            {note ? <p className="mt-2 text-[14px] leading-snug">{note}</p> : null}
          </div>
        ))}
      </div>
    </Frame>
  );
}

/* ---------- Split: how one amount becomes another, step by step ---------- */

const money = (v: number) => (v < 0 ? `(${Math.abs(v).toLocaleString("en-US").replace(/,/g, " ")})` : v.toLocaleString("en-US").replace(/,/g, " "));

/** rows: [label, change, "t" for a running total]. shares: [name, amount] for the last total. */
export function Split({ rows, shares, caption }: { rows: Array<[ReactNode, number, string?]>; shares?: Array<[ReactNode, number]>; caption?: ReactNode }) {
  const steps: Array<{ label: ReactNode; v: number; kind?: string; to: number; lo: number; hi: number }> = [];
  for (const [label, v, kind] of rows) {
    const run = steps[steps.length - 1]?.to ?? 0;
    const from = kind === "t" ? 0 : run;
    const to = kind === "t" ? v : run + v;
    steps.push({ label, v, kind, to, lo: Math.min(from, to), hi: Math.max(from, to) });
  }
  const bottom = Math.min(0, ...steps.map((s) => s.lo));
  const span = Math.max(...steps.map((s) => s.hi)) - bottom;
  const whole = shares?.reduce((t, s) => t + Math.abs(s[1]), 0) ?? 1;
  const last = steps[steps.length - 1];
  return (
    <Frame caption={caption}>
      <div className="space-y-3">
        {steps.map((s, k) => (
          <div key={k}>
            <p className="flex items-baseline justify-between gap-4 text-[15.5px]">
              <span className={s.kind === "t" ? "font-semibold text-foreground" : "text-body"}>{s.label}</span>
              <span className={`${num} font-semibold ${k === steps.length - 1 ? "text-gold" : "text-foreground"}`}>{money(s.v)}</span>
            </p>
            <div aria-hidden className="relative mt-1 h-5">
              <span className="absolute inset-y-0 rounded-md" style={{ left: `${((s.lo - bottom) / span) * 100}%`, width: `${Math.max(1, ((s.hi - s.lo) / span) * 100)}%`, background: k === steps.length - 1 ? C.gold : s.kind === "t" ? "#f0ede8" : s.v < 0 ? STEEL : SILVER }} />
            </div>
          </div>
        ))}
      </div>
      {shares ? (
        <div className="mt-3 flex gap-1.5" style={{ marginLeft: `${((last.lo - bottom) / span) * 100}%`, width: `${Math.max(56, ((last.hi - last.lo) / span) * 100)}%` }}>
          {shares.map(([name, v], k) => (
            <span key={k} className="min-w-0 rounded-lg bg-[#39434a] px-2.5 py-2 text-[14px] leading-tight text-body" style={{ flex: `${Math.abs(v) / whole} 1 0%` }}>
              {name}<b className={`${num} block text-[16px] text-foreground`}>{money(v)}</b>
            </span>
          ))}
        </div>
      ) : null}
    </Frame>
  );
}

/* ---------- Lines: a value over time ---------- */

/** series: [name, one value for each x, "g"]. The scale starts at 0 unless from says otherwise; values below 0 hang under the line. */
export function Lines({ xs, series, x = "Year", y, unit = "", from = 0, caption, label, dots = true }: {
  xs: Array<string | number>; series: Array<[string, number[], string?]>; x?: string; y: string; unit?: string; from?: number; caption?: ReactNode; label: string; dots?: boolean;
}) {
  const L = 52, R = 322, T = 34, B = 206;
  const all = series.flatMap((s) => s[1]);
  const lo = Math.min(from, ...all), hi = Math.max(from, ...all);
  const px = (i: number) => L + 14 + (i * (R - L - 20)) / Math.max(1, xs.length - 1);
  const py = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const show = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v)).replace("-", "−");
  // Names sit beside the last point, pushed apart when two lines end close together.
  const ends = series.map(([name, vs, pick]) => ({ name, pick, y: py(vs[vs.length - 1]) })).sort((a, b) => a.y - b.y);
  ends.forEach((e, k) => { if (k && e.y - ends[k - 1].y < 16) e.y = ends[k - 1].y + 16; });
  return (
    <Frame caption={caption}>
      <svg role="img" aria-label={label} viewBox="0 0 400 244" className="mx-auto block h-auto w-full max-w-[560px]">
        <Txt x={L - 4} y={T - 16} color={C.faint} size={12} weight={500}>{y}</Txt>
        <path d={`M${L} ${T - 6} V${B + (lo < 0 ? 4 : 0)}`} fill="none" strokeWidth={1.8} strokeLinecap="round" style={{ stroke: C.ink }} />
        <path d={`M${L} ${py(from)} H${R + 8}`} fill="none" strokeWidth={1.8} strokeLinecap="round" style={{ stroke: C.ink }} />
        {[...new Set([lo, from, hi])].map((v) => <Txt key={v} x={L - 8} y={py(v) + 4} color={C.faint} size={12} weight={500} anchor="end">{show(v)}{unit}</Txt>)}
        {xs.map((v, i) => <Txt key={i} x={px(i)} y={B + 22} color={C.faint} size={12} weight={500} anchor="middle">{v}</Txt>)}
        <Txt x={R + 8} y={B + 36} color={C.faint} size={12} weight={500} anchor="end">{x}</Txt>
        {series.map(([name, vs, pick]) => (
          <g key={name}>
            <polyline points={vs.map((v, i) => `${px(i)},${py(v)}`).join(" ")} fill="none" strokeWidth={pick ? 4 : 3} strokeLinejoin="round" strokeLinecap="round" style={{ stroke: pick ? C.gold : C.grey }} />
            {dots ? vs.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r={pick ? 4.5 : 3.8} style={{ fill: pick ? C.gold : C.grey }} />) : null}
          </g>
        ))}
        {ends.map((e) => <Txt key={e.name} x={R + 4} y={e.y + 4} color={e.pick ? C.gold : C.ink} size={12} weight={700}>{e.name}</Txt>)}
      </svg>
    </Frame>
  );
}
