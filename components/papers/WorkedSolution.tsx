import Link from "next/link";
import type { ReactNode } from "react";
import { SAME_PAPER, stemOf } from "@/lib/same-paper";
import solutions from "@/lib/worked-solutions.json";

/**
 * "Worked solution": a step by step solution to a written paper, question by
 * question, each part folded so a student can try it first. Data comes from
 * tools/worked_solutions.py, which only writes solutions that passed an
 * independent check and the script's own rules. Server component, no client
 * script: <details> opens and closes without JavaScript.
 */

type Span = { t: string; b?: number };
type Block =
  | { k: "p"; t: Span[] }
  | { k: "ol" | "ul"; items: { t: Span[]; sub: Span[][] }[] }
  | { k: "table"; head: Span[][]; rows: { c: Span[][]; total: number }[] };
type Part = { label: string; title: string; marks: number; blocks: Block[] };
type Question = { title: string; marks: number; parts: Part[] };
type Solution = { total: number; questions: Question[] };

const ALL = solutions as unknown as Record<string, Solution>;

/** "9706_m25_qp_32.pdf" -> "9706_m25_32". */
export function solutionFor(qpName: string): Solution | null {
  const stem = stemOf(qpName);
  return ALL[stem] ?? ALL[SAME_PAPER[stem]?.stem] ?? null;
}

function Text({ spans }: { spans: Span[] }) {
  return (
    <>
      {spans.map((s, i) =>
        s.b ? (
          <strong key={i} className="font-semibold text-foreground">
            {s.t}
          </strong>
        ) : (
          <span key={i}>{s.t}</span>
        ),
      )}
    </>
  );
}

const plain = (c: Span[] | undefined) => (c ?? []).map((s) => s.t).join("").trim();

/**
 * Words sit on the left and figures on the right, as in an exam answer. A column
 * holds words when its heading is Date or Details, or most filled cells start with a letter.
 */
function columnClasses(b: Extract<Block, { k: "table" }>): string[] {
  return b.head.map((h, i) => {
    if (i === 0) return "";
    const name = plain(h);
    if (name === "Date") return "whitespace-nowrap pl-3";
    const filled = b.rows.map((r) => plain(r.c[i])).filter(Boolean);
    const words = filled.filter((c) => /^[A-Za-z]/.test(c)).length;
    if (name === "Details" || (filled.length > 0 && words > filled.length / 2)) return "min-w-32 pl-3";
    return "whitespace-nowrap pl-3 text-right tabular-nums";
  });
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i): ReactNode => {
        if (b.k === "p")
          return (
            <p key={i} className="mt-3">
              <Text spans={b.t} />
            </p>
          );
        if (b.k === "table") {
          const col = columnClasses(b);
          return (
            <div key={i} className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[18rem] border-collapse text-left text-[15px] tabular-nums">
                <thead>
                  <tr className="border-b border-hairline text-foreground">
                    {b.head.map((c, j) => (
                      <th key={j} scope="col" className={`py-2 pr-4 font-semibold last:pr-0 ${col[j] ?? ""}`}>
                        <Text spans={c} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, j) => (
                    <tr key={j} className={r.total ? "border-t border-hairline font-semibold text-foreground" : ""}>
                      {r.c.map((c, k) => (
                        <td key={k} className={`py-1.5 pr-4 align-top last:pr-0 ${col[k] ?? ""}`}>
                          <Text spans={r.total ? c.map((s) => ({ t: s.t })) : c} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const List = b.k === "ol" ? "ol" : "ul";
        return (
          <List key={i} className={`mt-3 space-y-1.5 pl-5 ${b.k === "ol" ? "list-decimal" : "list-disc"} marker:text-faint`}>
            {b.items.map((it, j) => (
              <li key={j} className="pl-1">
                <Text spans={it.t} />
                {it.sub.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-faint">
                    {it.sub.map((s, k) => (
                      <li key={k} className="pl-1">
                        <Text spans={s} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </List>
        );
      })}
    </>
  );
}

const plural = (n: number) => `${n} mark${n === 1 ? "" : "s"}`;

export function WorkedSolution({ qpName, code, pageHref }: { qpName: string; code: string; pageHref?: (n: number) => string }) {
  const s = solutionFor(qpName);
  if (!s) return null;
  const same = SAME_PAPER[stemOf(qpName)];
  if (same)
    return (
      <section aria-labelledby="ws-h" className="mt-14 max-w-[72ch]">
        <h2 id="ws-h" className="text-lg font-semibold text-foreground">
          Worked solution
        </h2>
        <p className="mt-1 text-base leading-relaxed text-muted-foreground">
          This is the same paper as {same.name}, word for word. Every question is solved step by step there.
        </p>
        <Link href={same.href} className="mt-4 inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          Open the worked solution
        </Link>
      </section>
    );
  const many = s.questions.length > 1;
  const qid = (i: number) => `ws-q${i + 1}`;
  return (
    <section aria-labelledby="ws-h" className="mt-14 max-w-[72ch]">
      <h2 id="ws-h" className="text-lg font-semibold text-foreground">
        Worked solution
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Every question on {code} solved step by step, with the working laid out the way it should look in the exam. Try each part first, then open it.
      </p>
      {many && (
        <ul aria-label="Jump to a question" className="mt-4 flex flex-wrap gap-2">
          {s.questions.map((q, i) => (
            <li key={i}>
              <a
                href={`#${qid(i)}`}
                className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {q.title.match(/^Question\s+\d+/)?.[0] ?? q.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {s.questions.map((q, i) => (
        <div key={i} id={qid(i)} className="mt-8 scroll-mt-24">
          <h3 className="text-base font-semibold text-foreground">
            {q.title} <span className="font-normal text-faint">({plural(q.marks)})</span>
          </h3>
          {pageHref && (
            <a href={pageHref(Number(q.title.match(/^Question\s+(\d+)/i)?.[1] ?? i + 1))} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 hover:text-foreground">
              This question on its own page
            </a>
          )}
          <div className="mt-1">
            {q.parts.map((p, j) => (
              <details key={j} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="size-2 flex-none rounded-full bg-hairline-strong transition-colors duration-150 group-open:bg-gold" />
                  <span className="flex-1">
                    <span className="font-semibold">{p.label}</span> {p.title}
                  </span>
                  <span className="flex-none text-sm text-faint">{plural(p.marks)}</span>
                </summary>
                <div className="pb-6 pl-5 text-base leading-relaxed text-muted-foreground">
                  <Blocks blocks={p.blocks} />
                </div>
              </details>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
