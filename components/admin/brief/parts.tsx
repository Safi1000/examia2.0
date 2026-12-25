"use client";

import { cld } from "@/lib/cld";
import { ENOUGH, pct, type TopicMarks } from "@/lib/mark-data";
import type { Kid, TestLine } from "@/lib/class-brief";

export const tone = (p: number) => (p >= 70 ? "var(--color-success)" : p >= 50 ? "var(--color-warning)" : "var(--color-error)");

/** A small photo, or the student's initials. */
export function Face({ k, size = 32 }: { k: Pick<Kid, "name" | "photo">; size?: number }) {
  const at = { width: size, height: size };
  // eslint-disable-next-line @next/next/no-img-element
  if (k.photo) return <img src={cld(k.photo, 96)} alt="" title={k.name} loading="lazy" className="shrink-0 rounded-full object-cover" style={at} />;
  return <span aria-hidden title={k.name} className="grid shrink-0 place-items-center rounded-full bg-white/[0.08] font-semibold text-ink-2" style={{ ...at, fontSize: Math.round(size * 0.38) }}>{k.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>;
}
export function Faces({ ks, size = 26, max = 6 }: { ks: Kid[]; size?: number; max?: number }) {
  return <span className="flex items-center gap-1">{ks.slice(0, max).map((k) => <Face key={k.id} k={k} size={size} />)}{ks.length > max && <span className="ml-1 text-sm tabular-nums text-ink-3">and {ks.length - max} more</span>}</span>;
}

/**
 * "Remind Maryam Raza", then "Maryam Raza, reminded". On the tablet the longer line's width is kept from the
 * start, so a tap never moves the next name under the finger.
 */
export function RemindLabel({ name, reminded }: { name: string; reminded: boolean }) {
  const done = `${name}, reminded`;
  return (
    <span className="tab:grid tab:justify-items-center">
      <span className="tab:col-start-1 tab:row-start-1">{reminded ? done : `Remind ${name}`}</span>
      <span aria-hidden className="invisible hidden tab:col-start-1 tab:row-start-1 tab:block">{done}</span>
    </span>
  );
}

const said = (t: TestLine) => (t.got !== null ? `${pct({ got: t.got, of: t.of })}%` : t.waiting ? "Being marked" : "Not sat");
export const lastMark = (k: Kid) => (k.tests.length ? said(k.tests.at(-1)!) : "None yet");

/** The last three tests as small columns; a test not sat is an empty column. */
export function Cols({ t }: { t: TestLine[] }) {
  return (
    <span className="flex h-8 items-end gap-1" role="img" aria-label={t.map((x) => `${x.name}: ${said(x)}`).join(", ") || "No tests yet"}>
      {t.map((x, i) => {
        const p = x.got === null ? 0 : pct({ got: x.got, of: x.of });
        return <span key={x.id} title={`${x.name}, ${x.date}: ${x.got === null ? said(x) : `${x.got} of ${x.of}`}`} className="flex h-full w-3 items-end rounded-[3px] bg-white/[0.07]"><span className="w-full rounded-[3px]" style={{ height: `${p}%`, background: i === t.length - 1 ? tone(p) : "var(--color-ink-3)" }} /></span>;
      })}
    </span>
  );
}

/** Topic bars that always say how many marks they stand on. */
export function Bars({ t, max = 6, one = false }: { t: TopicMarks[]; max?: number; /** One paper: just its marks, no word on what is too little to judge. */ one?: boolean }) {
  if (!t.length) return <p className="text-sm text-ink-3">Shows once papers are marked question by question.</p>;
  return (
    <div className="space-y-3">
      {[...t].sort((a, b) => Number(a.of < ENOUGH) - Number(b.of < ENOUGH) || pct(a) - pct(b)).slice(0, max).map((x) => (
        <div key={x.name}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 text-ink-2">{x.name}</span>
            <span className="shrink-0 tabular-nums text-ink-3">{x.got} of {x.of} marks{x.of >= ENOUGH && <span className="ml-2 inline-block w-10 text-right font-semibold text-ink">{pct(x)}%</span>}</span>
          </div>
          {x.of < ENOUGH && !one ? <p className="text-sm text-ink-3">Too few marks to judge yet</p> : <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full rounded-full" style={{ width: `${pct(x)}%`, background: tone(pct(x)) }} /></div>}
        </div>
      ))}
    </div>
  );
}

/** One student with the evidence behind every number. `own`: Hamza's private note, never shown to staff. */
export function KidView({ k, own }: { k: Kid; own?: string }) {
  const cap = "mb-2 text-sm font-semibold text-ink-3";
  const missed = k.homework.filter((h) => !h.done), away = k.classes.filter((c) => !c.here);
  const lines = [["From marking", k.hand?.note?.text], ["Task", k.hand?.fix?.stage === "done" ? "" : k.hand?.fix?.task], ["Your note", own]].filter((x) => x[1]);
  return (
    <div className="grid gap-x-10 gap-y-6 text-sm sm:grid-cols-2">
      <div>
        <p className={cap}>Tests</p>
        {!k.tests.length && <p className="text-ink-3">None yet</p>}
        <ul className="space-y-2.5">
          {[...k.tests].reverse().map((t) => {
            const p = t.got === null ? 0 : pct({ got: t.got, of: t.of });
            return (
              <li key={t.id}>
                <div className="mb-1 flex items-baseline justify-between gap-3"><span className="min-w-0 text-ink-2">{t.name}, {t.date}</span><span className="shrink-0 tabular-nums text-ink-3">{t.got === null ? said(t) : <>{t.got} of {t.of}<span className="ml-2 inline-block w-10 text-right font-semibold text-ink">{p}%</span></>}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full rounded-full" style={{ width: `${p}%`, background: tone(p) }} /></div>
              </li>
            );
          })}
        </ul>
      </div>
      <div><p className={cap}>Topics, from marked papers</p><Bars t={k.topics} /></div>
      <div><p className={cap}>Homework</p><p className="text-ink">{k.homework.length ? `${k.homework.length - missed.length} of ${k.homework.length} handed in` : "None set"}</p>{missed.map((h) => <p key={h.name} className="text-ink-2">Missing: {h.name}</p>)}</div>
      <div><p className={cap}>Classes</p><p className="text-ink">{k.classes.length ? `${k.classes.length - away.length} of ${k.classes.length} attended` : "None marked yet"}</p>{away.length > 0 && <p className="text-ink-2">Missed: {away.map((c) => c.date).join(", ")}</p>}</div>
      {lines.length > 0 && <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-1.5 sm:col-span-2">{lines.map(([a, b]) => <div key={a} className="contents"><dt className="text-ink-3">{a}</dt><dd className="text-ink">{b}</dd></div>)}</dl>}
    </div>
  );
}
