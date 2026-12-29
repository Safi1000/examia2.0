import Link from "next/link";
import { FINDINGS, count, marksWords } from "@/lib/findings";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";

/**
 * June against November, for /questions/may-june-vs-october-november: one dot
 * for each matched pair of papers, then the same count by syllabus. All of it is
 * read from lib/findings.json (scripts/build-findings.mjs).
 */
const D = FINDINGS.juneNovember;
const T = D.total;

const inline = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

/** One row of dots per group, drawn as a single dashed line so 208 dots cost nothing to load. */
function Dots({ n, gold }: { n: number; gold?: boolean }) {
  const PER_ROW = 26;
  const rows = Math.ceil(n / PER_ROW);
  return (
    <svg aria-hidden viewBox={`0 0 ${PER_ROW * 12} ${rows * 12}`} className={`mt-3 block w-full max-w-[33rem] ${gold ? "text-gold" : "text-ink-3"}`}>
      {Array.from({ length: rows }, (_, r) => {
        const inRow = Math.min(PER_ROW, n - r * PER_ROW);
        return <path key={r} d={`M6 ${r * 12 + 6}H${(inRow - 1) * 12 + 6.01}`} stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray="0 12" fill="none" />;
      })}
    </svg>
  );
}

const groups = [
  { key: "more", label: "November needed more marks", n: T.more },
  { key: "same", label: "The same", n: T.same },
  { key: "less", label: "November needed fewer marks", n: T.less },
];
const most = Math.max(...groups.map((g) => g.n));

const name = (code: string) => PAST_PAPER_SYLLABI.find((s) => s.code === code)!;
const gapCell = (gap: number) => (gap === 0 ? "None" : `${Math.abs(gap)} ${gap > 0 ? "more" : "fewer"}`);

export function JuneNovember() {
  const w = D.widest;
  return (
    <div className="space-y-6">
      <p>
        Each dot is one pair: the same paper and variant, sat in June and in November of the same year. I looked at the lowest mark that earned an A.
      </p>
      <ul className="space-y-6" aria-label={`${T.pairs} pairs of papers, ${D.from} to ${D.to}`}>
        {groups.map((g) => (
          <li key={g.key}>
            <p className="flex max-w-[33rem] items-baseline justify-between gap-4 text-base font-semibold text-foreground">
              <span>{g.label}</span>
              <span className="tabular-nums">{g.n}</span>
            </p>
            <Dots n={g.n} gold={g.n === most} />
          </li>
        ))}
      </ul>
      <p>
        So November is not harder. If anything it leans the other way: it needed a higher mark more often than a lower one. A higher mark usually means Cambridge judged the paper easier. The lean is tiny, about{" "}
        {marksWords(T.gap)} on average, so do not pick your series because of it.
      </p>
      <p>
        One paper can still move a lot. The widest gap was {w.code}/{w.pv} in {w.year}: {w.june} out of {w.max} in June, {w.november} in November. When you mark a past paper, use the{" "}
        <Link prefetch={false} href="/grade-thresholds" className={inline}>
          grade marks for that exact paper
        </Link>
        .
      </p>

      <table className="w-full border-collapse text-left text-base tabular-nums">
        <caption className="pb-3 text-left text-base font-semibold text-foreground">The A mark in November against June, by syllabus</caption>
        <thead>
          <tr className="align-bottom text-sm font-semibold text-muted-foreground">
            <th scope="col" className="py-2 pr-2 font-semibold">Syllabus</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Higher</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Same</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Lower</th>
            <th scope="col" className="py-2 pl-2 text-right font-semibold">Average gap</th>
          </tr>
        </thead>
        <tbody>
          {D.bySyllabus.map((r) => {
            const s = name(r.code);
            return (
              <tr key={r.code} className="border-t border-hairline">
                <th scope="row" className="py-3 pr-2 font-semibold text-foreground">
                  {r.code} <span className="hidden font-normal text-muted-foreground sm:inline">{s.level === "IGCSE" ? "IGCSE" : "A Level"} {s.subject}</span>
                </th>
                <td className="px-2 py-3 text-right">{r.more}</td>
                <td className="px-2 py-3 text-right">{r.same}</td>
                <td className="px-2 py-3 text-right">{r.less}</td>
                <td className="py-3 pl-2 text-right">{gapCell(r.gap)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-base leading-relaxed text-muted-foreground">
        O Level {D.sameAsIgcse.map((x) => x.oLevel).join(", ").replace(/, (\d+)$/, " and $1")} had the same A marks as the IGCSE papers in all {count(D.sameAsIgcse.reduce((n, x) => n + x.of, 0))} cases I checked, so I counted those papers once. This compares the
        papers only. It does not tell you who sat them.
      </p>
    </div>
  );
}
