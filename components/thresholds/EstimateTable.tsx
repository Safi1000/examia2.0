import type { ReactNode } from "react";
import type { Estimate, EstimateRow } from "@/lib/threshold-estimates";

/**
 * My estimate for each paper of the next series, or its score once the real
 * marks are held. One short table for each variant: variant 2 first, the others
 * one tap away. Everything is in the page's HTML.
 */
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const range = ([low, high]: [number, number], share: boolean) => (low === high ? `${low}` : `${low} to ${high}`) + (share ? "%" : "");
const marks = (n: number, share: boolean) => `${n}${share ? "%" : ""}`;
const listed = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const cell = "py-3 pl-2 text-right tabular-nums";

function VariantTable({ variant, rows, code, scored, named }: { variant: string; /** Its name is already on the button above it. */ named?: boolean; rows: EstimateRow[]; code: string; scored: boolean }) {
  const head = scored ? ["My range for an A", "Real mark", "Result"] : ["Out of", "A", "C", "E"];
  return (
    <table className="w-full max-w-2xl border-collapse text-left text-base text-body">
      <caption className={named ? "sr-only" : "pb-1 text-left text-base font-semibold text-foreground"}>Variant {variant}</caption>
      <thead>
        <tr className="align-bottom text-sm text-muted-foreground">
          <th scope="col" className="py-2 font-semibold">Paper</th>
          {head.map((h) => (
            <th key={h} scope="col" className="py-2 pl-2 text-right font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.pv} className="border-t border-hairline">
            <th scope="row" className="whitespace-nowrap py-3 font-semibold text-foreground">
              <span className="sr-only">{code}/</span>
              {r.pv}
            </th>
            {scored ? (
              <>
                <td className={cell}>{range(r.A, r.share)}</td>
                <td className={`${cell} font-semibold text-foreground`}>{r.real === null ? "" : marks(r.real, r.share)}</td>
                <td className={cell}>{r.missedBy === 0 ? "Inside" : `Missed by ${marks(r.missedBy, r.share)}`}</td>
              </>
            ) : (
              <>
                <td className={cell}>{r.share ? "changes" : r.max}</td>
                <td className={`${cell} font-semibold text-foreground`}>{range(r.A, r.share)}</td>
                <td className={cell}>{range(r.C, r.share)}</td>
                <td className={cell}>{range(r.E, r.share)}</td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function EstimateSection({ code, estimate, resultsOut }: { code: string; estimate: Estimate; /** Results day has come for this syllabus. */ resultsOut: boolean }) {
  const { name, record, history, score } = estimate;
  const scored = score.of > 0;
  const rows = scored ? estimate.rows.filter((r) => r.real !== null) : estimate.rows;
  const variants = [...new Set(rows.map((r) => r.pv[1]))].sort((a, b) => Number(b === "2") - Number(a === "2") || a.localeCompare(b));
  const [first, ...others] = variants;
  const table = (v: string, named?: boolean) => <VariantTable key={v} named={named} variant={v} rows={rows.filter((r) => r.pv[1] === v)} code={code} scored={scored} />;
  const share = rows.some((r) => r.share);

  let intro: ReactNode;
  if (scored)
    intro = (
      <p>
        {score.inside} of {score.of} A marks landed inside my range. I made these ranges on {day(estimate.made)} and have not changed them since.
      </p>
    );
  else
    intro = (
      <p>
        The lowest mark I expect for each grade, made on {day(estimate.made)} from the last three exams of the same paper.{" "}
        {resultsOut ? "The real marks are not on this page yet." : "Cambridge has not published the real ones yet."}
      </p>
    );

  return (
    <section id="estimate" aria-labelledby="estimate-h" className="mt-16 scroll-mt-24">
      <h2 id="estimate-h" className="text-2xl font-bold leading-tight text-foreground md:text-3xl">
        {scored ? "How close was my estimate?" : `What ${name} will probably need`}
      </h2>
      <div className="mt-3 max-w-[68ch] text-lg leading-relaxed text-muted-foreground">{intro}</div>

      <div className="mt-6">{table(first)}</div>
      {others.length > 0 && (
        <details className="group mt-2">
          <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
            Show variant{others.length > 1 ? "s" : ""} {listed(others)}
            <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 text-faint transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </summary>
          <div className="space-y-8 pt-4">{others.map((v) => table(v, others.length === 1))}</div>
        </details>
      )}

      <div className="mt-4 max-w-[64ch] space-y-3 text-base leading-relaxed text-muted-foreground">
        {share && <p>Some of these papers change in 2027. Their ranges are a percentage of the total, so treat them as a rough guide.</p>}
        {!scored && (
          <p>
            Can you trust it? I tried the same steps on the {record.papers} papers from {record.from} to {record.to}, using only grade marks from earlier exams. The real A mark was inside my range on{" "}
            {record.inside} of them. The others missed it by {record.furthestOutside} marks or fewer.
            {history.of > 0 && (history.code === code ? ` For ${code} it was ${history.inside} of ${history.of}.` : ` O Level ${code} shares its papers with IGCSE ${history.code}, and there it was ${history.inside} of ${history.of}.`)}
          </p>
        )}
        <p>These are for each paper. Your final grade adds your papers together.</p>
      </div>
    </section>
  );
}
