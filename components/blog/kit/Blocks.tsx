/**
 * Article blocks that turn text into something to look at: wrong and right
 * pairs, tap to reveal answers, numbered worked steps, two ideas side by side,
 * a 2 x 2 grid, a month strip, a sum, a T account and a formula.
 * Server rendered, no script. Usage for each is in content/blog/README.md.
 */
import type { ReactNode } from "react";

const num = "tabular-nums whitespace-nowrap text-right";

/* ---------- Wrong and right pairs ---------- */

export function Mistakes({ children }: { children: ReactNode }) {
  return <div className="mt-6 space-y-1">{children}</div>;
}

export function Mistake({ wrong, right, source }: { wrong: ReactNode; right: ReactNode; source?: ReactNode }) {
  return (
    <div className="grid grid-cols-[26px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 py-3.5 text-[17px] leading-normal">
      {/* Option B (Hamza, 13 Dec 2026): gold leads, coral means wrong, green means right. Nothing else gets a colour. */}
      <span aria-hidden="true" className="mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-error text-[13px] font-extrabold leading-none text-on-brand">✕</span>
      <span className="text-muted-foreground"><span className="sr-only">Wrong: </span>{wrong}</span>
      <span aria-hidden="true" className="mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-success text-[13px] font-extrabold leading-none text-on-brand">✓</span>
      <span className="text-foreground"><span className="sr-only">Right: </span>{right}</span>
      {source ? <small className="col-start-2 text-[14px] text-faint">{source}</small> : null}
    </div>
  );
}

/* ---------- Tap to reveal ---------- */

export function Answer({ children, label = "Show answer" }: { children: ReactNode; label?: string }) {
  return (
    <details className="group mt-3">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-full text-[16px] font-semibold text-gold group-open:text-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{label}</span>
        <span className="hidden group-open:inline">Answer</span>
      </summary>
      <div className="text-foreground [&>p:first-child]:mt-1">{children}</div>
    </details>
  );
}

/* ---------- Numbered worked steps ---------- */

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="mt-6 list-none space-y-6 p-0 [counter-reset:kit]">{children}</ol>;
}

export function Step({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <li className="relative pl-[50px] [counter-increment:kit] before:absolute before:left-0 before:top-0 before:grid before:size-8 before:place-items-center before:rounded-full before:border-[1.5px] before:border-gold before:text-sm before:font-extrabold before:text-gold before:content-[counter(kit)]">
      <span className="block text-lg font-semibold text-foreground">{title}</span>
      <div className="text-lg leading-[1.7] text-body [&>p:first-child]:mt-1">{children}</div>
    </li>
  );
}

/** A key result in large gold figures, inside a step or on its own. */
export function Big({ children }: { children: ReactNode }) {
  return <span className="mt-1 block text-3xl font-extrabold leading-tight tabular-nums text-gold">{children}</span>;
}

/* ---------- Two ideas side by side ---------- */

export function Pair({ children }: { children: ReactNode }) {
  return <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">{children}</div>;
}

export function Half({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="font-semibold text-foreground">{title}</p>
      <div className="text-[16px] leading-relaxed text-body [&>p]:mt-1.5 [&>p]:text-[16px] [&>p]:leading-relaxed">{children}</div>
    </div>
  );
}

/* ---------- 2 x 2 grid ---------- */

type Cell = { title: ReactNode; note?: ReactNode; tag?: ReactNode; gold?: boolean };

/** cols and rows name the two sides; cells go left to right, top to bottom. */
export function Quadrant({ cols, rows, cells, label }: { cols: [string, string]; rows: [string, string]; cells: Cell[]; label?: string }) {
  return (
    <div role="group" aria-label={label ?? `${rows.join(" and ")} by ${cols.join(" and ")}`} className="mt-8 grid grid-cols-[fit-content(84px)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5 sm:grid-cols-[fit-content(190px)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
      <span />
      {cols.map((c) => <span key={c} className="text-center text-[14px] font-semibold text-faint">{c}</span>)}
      {[0, 1].map((r) => (
        <div key={r} className="contents">
          <span className="self-center pr-1 text-right text-[13px] font-semibold text-faint sm:text-[14px]">{rows[r]}</span>
          {cells.slice(r * 2, r * 2 + 2).map((c, k) => (
            <div key={k} className={`rounded-tile p-3.5 sm:p-4 ${c.gold ? "bg-gold-tint" : "bg-card-raised"}`}>
              <p className="text-[15px] font-bold leading-snug text-foreground sm:text-base">{c.title}</p>
              {c.note ? <p className="mt-1 text-[13.5px] leading-snug text-faint sm:text-sm">{c.note}</p> : null}
              {c.tag ? <p className={`mt-2 text-[14px] font-bold ${c.gold ? "text-gold" : "text-foreground"}`}>{c.tag}</p> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- Month strip ---------- */

/**
 * months: "Jul Aug Sep ...". marks: one letter per month: p (before this
 * period, dark), n (this period, grey), g (the one to notice, gold outline).
 * The three legend lines name what p, n and g mean.
 */
export function MonthStrip({ months, marks, p, n, g, c }: { months: string; marks: string; p?: string; n?: string; g?: string; c?: string }) {
  const ms = months.split(/\s+/).filter(Boolean);
  const ks = marks.replace(/\s+/g, "").split("");
  const fill = (k: string) => (k === "g" ? "" : k === "c" ? "bg-gold" : k === "p" ? "bg-[#2c3136]" : "bg-[#5b6770]");
  // Inline so no page wide border rule can grey it out.
  const line = (k: string) => (k === "g" ? { border: "2px dashed var(--color-gold)" } : undefined);
  const legend = ([["p", p], ["n", n], ["g", g], ["c", c]] as const).filter(([, t]) => t);
  return (
    <figure className="mt-7">
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(0, 1fr))` }}>
        {ms.map((m, k) => (
          <div key={k} className="text-center text-[11px] text-faint sm:text-[13px]">
            <span className={`mb-1.5 block h-9 rounded-lg sm:h-12 ${fill(ks[k] ?? "n")}`} style={line(ks[k] ?? "n")} />
            {m}
          </div>
        ))}
      </div>
      <figcaption className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14.5px] text-body">
        {legend.map(([k, t]) => (
          <span key={k} className="inline-flex items-center gap-2"><i className={`inline-block size-3.5 rounded ${fill(k)}`} style={line(k)} />{t}</span>
        ))}
      </figcaption>
    </figure>
  );
}

/* ---------- A sum ---------- */

/** rows: [label, amount]. gold: row numbers (from 1) to pick out. total: [label, amount]. */
export function Sum({ rows, total, gold = [] }: { rows: Array<[ReactNode, ReactNode]>; total?: [ReactNode, ReactNode]; gold?: number[] }) {
  return (
    <div className="mt-7 max-w-[520px] text-[17px]">
      {rows.map(([l, v], k) => (
        <div key={k} className="flex justify-between gap-4 py-1.5">
          <span className={gold.includes(k + 1) ? "text-foreground" : "text-body"}>{l}</span>
          <span className={`${num} ${gold.includes(k + 1) ? "font-semibold text-gold" : "text-body"}`}>{v}</span>
        </div>
      ))}
      {total ? (
        <div className="mt-1 flex justify-between gap-4 pt-1.5 text-[19px] font-extrabold text-foreground">
          <span>{total[0]}</span>
          <span className={`${num} text-gold`}>{total[1]}</span>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- T account ---------- */

type Entry = [ReactNode, ReactNode, ReactNode]; // date, details, amount

/** "2025 Jul 1" shows the year on its own line, so a narrow phone column never strands the day. */
function splitYear(d: ReactNode): ReactNode {
  if (typeof d !== "string") return d;
  const m = d.match(/^(\d{4})\s+(.+)$/);
  return m ? <><span className="block">{m[1]}</span><span className="block whitespace-nowrap">{m[2]}</span></> : <span className="whitespace-nowrap">{d}</span>;
}

/**
 * A ledger account the way it is drawn in the exam. One table, so both sides
 * always sit level, totals included, even when a line wraps on a phone.
 * total: the figure under both sides. after: lines below the totals (b/d).
 */
export function TAccount({ title, dr, cr, total, after }: { title: ReactNode; dr: Entry[]; cr: Entry[]; total?: ReactNode; after?: { dr?: Entry[]; cr?: Entry[] } }) {
  const blank: Entry = ["", "", ""];
  const zip = (a: Entry[] = [], b: Entry[] = []) =>
    Array.from({ length: Math.max(a.length, b.length) }, (_, k) => [a[k] ?? blank, b[k] ?? blank] as const);
  const cells = ([d, t, v]: Entry, right: boolean, gold = false) => (
    <>
      <td className={`py-1 pr-1.5 align-top text-faint sm:pr-2 ${right ? "border-l-2 border-foreground/70 pl-1.5 sm:pl-3" : "pl-0"}`}>{splitYear(d)}</td>
      <td className="py-1 pr-1.5 align-top sm:pr-2">{t}</td>
      <td className={`py-1 pr-0 align-top sm:pr-3 ${num} ${gold ? "font-semibold text-gold" : ""}`}>{v}</td>
    </>
  );
  const totalCells = (right: boolean) => (
    <>
      <td className={right ? "border-l-2 border-foreground/70" : ""} />
      <td />
      <td className={`py-1 sm:pr-3 ${num}`}>
        <span className="inline-block py-0.5 font-semibold text-foreground" style={{ borderTop: "1px solid var(--color-hairline-strong)", borderBottom: "3px double var(--color-hairline-strong)" }}>{total}</span>
      </td>
    </>
  );
  return (
    <figure className="mt-7">
      <table className="w-full table-fixed border-collapse text-left text-[12.5px] leading-snug text-body sm:text-[14.5px] sm:leading-normal">
        <caption className="pb-2 text-center text-[16px] font-bold text-foreground">{title}</caption>
        <colgroup>
          <col className="w-[3.3rem] sm:w-[5.6rem]" /><col /><col className="w-[3.2rem] sm:w-[4.4rem]" />
          <col className="w-[3.6rem] sm:w-[6.8rem]" /><col /><col className="w-[3.2rem] sm:w-[4.4rem]" />
        </colgroup>
        <thead>
          <tr className="border-t-2 border-foreground/70 text-[13px] font-semibold text-faint">
            <th colSpan={3} className="pb-1 pt-1.5 text-left font-semibold text-foreground">Debit</th>
            <th colSpan={3} className="border-l-2 border-foreground/70 pb-1 pr-0 pt-1.5 text-right font-semibold text-foreground sm:pr-3">Credit</th>
          </tr>
        </thead>
        <tbody>
          {zip(dr, cr).map(([l, r], k) => <tr key={k}>{cells(l, false)}{cells(r, true)}</tr>)}
          {total ? <tr>{totalCells(false)}{totalCells(true)}</tr> : null}
          {zip(after?.dr, after?.cr).map(([l, r], k) => <tr key={"a" + k} className="text-foreground">{cells(l, false, true)}{cells(r, true, true)}</tr>)}
        </tbody>
      </table>
    </figure>
  );
}

/* ---------- Formula ---------- */

/** A ratio or formula as a fraction: name = top over bottom, with an optional note. */
export function Formula({ name, top, bottom, times, note }: { name: ReactNode; top: ReactNode; bottom?: ReactNode; times?: ReactNode; note?: ReactNode }) {
  if (!bottom) {
    // No fraction: one line that wraps like a sentence, so "Name =" never sits alone on a phone.
    return (
      <div className="mt-7 text-[17px] leading-relaxed">
        <p className="text-foreground">
          <span className="font-bold">{name}</span>
          <span aria-hidden="true" className="px-3 text-faint">=</span>
          <span className="sr-only"> equals </span>
          {top}
          {times ? <><span aria-hidden="true" className="px-2 text-faint">×</span><span className="sr-only"> times </span>{times}</> : null}
        </p>
        {note ? <p className="mt-1 text-[15px] text-faint">{note}</p> : null}
      </div>
    );
  }
  return (
    <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-[17px]">
      <span className="font-bold text-foreground">{name}</span>
      <span aria-hidden="true" className="text-faint">=</span>
      <span className="sr-only">equals</span>
      {bottom ? (
        <span className="inline-flex flex-col items-center text-center">
          <span className="px-2 pb-1 text-foreground">{top}</span>
          <span className="w-full border-t-2 border-gold" aria-hidden="true" />
          <span className="sr-only">divided by</span>
          <span className="px-2 pt-1 text-foreground">{bottom}</span>
        </span>
      ) : (
        <span className="text-foreground">{top}</span>
      )}
      {times ? <span className="text-foreground"><span aria-hidden="true" className="text-faint">× </span><span className="sr-only">times </span>{times}</span> : null}
      {note ? <span className="basis-full text-[15px] text-faint">{note}</span> : null}
    </div>
  );
}

/* ---------- Financial statement layout ---------- */

/**
 * A statement set out the way the exam wants it: two money columns, headings,
 * indented "Less" lines, a line above each subtotal and a double line under
 * the final figure.
 * rows: [label, inner column, outer column, style]. style is any of
 *   "h" heading, "i" indented, "s" line above the outer figure (subtotal),
 *   "si" line above the inner figure, "t" final total (double line, gold).
 * Leave a column as "" when it is empty.
 */
export function Statement({ title, sub, cols = ["$", "$"], rows }: {
  title: ReactNode; sub?: ReactNode; cols?: [string, string]; rows: Array<[ReactNode, ReactNode?, ReactNode?, string?]>;
}) {
  const rule = "1px solid rgba(255, 255, 255, 0.35)";
  return (
    <figure className="mt-7 max-w-[560px]">
      <table className="w-full border-collapse text-left text-[15px] leading-snug text-body sm:text-[16px]">
        <caption className="pb-1 text-left">
          <span className="block text-[16px] font-bold text-foreground sm:text-[17px]">{title}</span>
          {sub ? <span className="block text-[14px] text-faint">{sub}</span> : null}
        </caption>
        <thead>
          <tr className="text-[13px] font-semibold text-faint">
            <th className="pb-1 font-semibold"><span className="sr-only">Item</span></th>
            <th className="w-[5.5rem] pb-1 text-right font-semibold">{cols[0]}</th>
            <th className="w-[5.5rem] pb-1 text-right font-semibold">{cols[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, a, b, style = ""], k) => {
            const head = style.includes("h");
            const total = style.includes("t");
            return (
              <tr key={k}>
                <td className={`py-1 pr-2 ${head ? "pt-3 font-semibold text-foreground" : ""} ${style.includes("i") ? "pl-5" : ""} ${total ? "font-bold text-foreground" : ""}`}>{label}</td>
                <td className={`py-1 ${num}`}>
                  {a ? <span className="inline-block" style={style.includes("si") ? { borderTop: rule, paddingTop: 2 } : undefined}>{a}</span> : null}
                </td>
                <td className={`py-1 ${num} ${total ? "font-bold text-gold" : ""}`}>
                  {b ? (
                    <span
                      className="inline-block"
                      style={total ? { borderTop: rule, borderBottom: "3px double var(--color-gold)", padding: "2px 0" } : /s(?!i)/.test(style) ? { borderTop: rule, paddingTop: 2 } : undefined}
                    >{b}</span>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}
