import { Blocks } from "@/components/papers/WorkedSolution";
import type { QuestionBlock, TypedPart } from "@/lib/question-pages";

/**
 * A past paper question typed out: clean text instead of a scanned page, so it
 * reads well on a phone, can be searched and copied, and needs no image.
 */

export function QuestionBlocks({ blocks }: { blocks: QuestionBlock[] }) {
  return (
    <>
      {blocks.map((b, i) =>
        b.k === "dated" ? (
          <dl key={i} className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 sm:grid-cols-[4.5rem_2rem_1fr]">
            {b.rows.map(([day, text], j) => (
              <div key={j} className="contents">
                <dt className="flex gap-4 tabular-nums text-muted-foreground sm:contents">
                  <span className="hidden sm:block">{j === 0 ? b.month : ""}</span>
                  <span className="text-right font-semibold text-foreground sm:block">
                    <span className="sm:hidden">{b.month.slice(0, 3)} </span>
                    {day}
                  </span>
                </dt>
                <dd className="text-body">{text}</dd>
              </div>
            ))}
          </dl>
        ) : b.k === "table" ? (
          <QuestionTable key={i} head={b.head} rows={b.rows} />
        ) : (
          <Blocks key={i} blocks={[b] as never} />
        ),
      )}
    </>
  );
}

type Cell = { t: string; b?: number }[];
const cellText = (c: Cell) => c.map((x, k) => (x.b ? <strong key={k} className="font-semibold text-foreground">{x.t}</strong> : <span key={k}>{x.t}</span>));

/**
 * A table printed in the question (a trial balance, a statement, data). On a phone the label column keeps a
 * readable width and figures never wrap; a wide table swipes sideways inside its own box.
 */
function QuestionTable({ head, rows }: { head: Cell[]; rows: { c: Cell[]; total: number }[] }) {
  const cols = head.length;
  const hasHead = head.some((c) => c.some((x) => x.t.trim()));
  return (
    <div className="mt-5 overflow-x-auto [scrollbar-width:thin]">
      <table className="w-full border-collapse text-left text-[15px] tabular-nums" style={{ minWidth: `${10 + 6.5 * (cols - 1)}rem` }}>
        {hasHead && (
          <thead>
            <tr className="text-muted-foreground">
              {head.map((c, j) => (
                <th key={j} scope="col" className={`pb-2 pr-4 align-bottom text-sm font-medium last:pr-0 ${j > 0 ? "whitespace-nowrap text-right" : ""}`}>
                  {cellText(c)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, j) => (
            <tr key={j} className={r.total ? "font-semibold text-foreground" : "text-body"}>
              {r.c.map((c, k) => (
                <td key={k} className={`py-1.5 pr-4 align-top last:pr-0 ${k === 0 ? "min-w-[9rem]" : "whitespace-nowrap text-right"} ${r.total && k > 0 ? "border-t border-white/15" : ""}`}>
                  {cellText(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The answer layout the paper gives (a cash book, an account): headings and any rows already filled in. */
export function AnswerLayout({ layout }: { layout: NonNullable<TypedPart["layout"]> }) {
  const cut = layout.split ?? layout.head.length;
  const sides = layout.split
    ? [
        { name: layout.sides?.[0] ?? "", head: layout.head.slice(0, cut), rows: layout.rows.map((r) => r.slice(0, cut)) },
        { name: layout.sides?.[1] ?? "", head: layout.head.slice(cut), rows: layout.rows.map((r) => r.slice(cut)) },
      ]
    : [{ name: "", head: layout.head, rows: layout.rows }];
  return (
    <figure className="mt-6">
      <figcaption className="text-sm font-medium text-muted-foreground">{layout.title ? `Answer in this layout: ${layout.title}` : "Answer in this layout"}</figcaption>
      <div className={`mt-3 grid gap-x-8 gap-y-6 ${sides.length > 1 ? "lg:grid-cols-2" : ""}`}>
        {sides.map((side, i) => (
          <div key={i} className="min-w-0">
            {side.name && <p className="mb-1 text-sm font-semibold text-foreground">{side.name}</p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[20rem] border-collapse text-left text-sm tabular-nums">
                <thead>
                  <tr className="text-muted-foreground">
                    {side.head.map((h, j) => (
                      <th key={j} scope="col" className={`pb-2 pr-3 align-bottom font-medium last:pr-0 ${j > 1 ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {side.rows
                    .filter((r) => r.some(Boolean))
                    .map((r, j) => (
                      <tr key={j} className="text-foreground">
                        {r.map((c, k) => (
                          <td key={k} className={`py-1.5 pr-3 italic last:pr-0 ${k > 1 ? "text-right" : ""}`}>
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  {[0, 1, 2, 3].map((j) => (
                    <tr key={`blank-${j}`} aria-hidden>
                      {side.head.map((_, k) => (
                        <td key={k} className="py-3 pr-3 last:pr-0">
                          <span className="block border-b border-dotted border-white/20" />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}
