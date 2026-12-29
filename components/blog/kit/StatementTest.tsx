"use client";

/**
 * A statement layout, and a way to test yourself on it. As it loads it is only the table: every
 * name is in the page. On a tap the line names turn into soft bars; the headings, figures and
 * totals stay as clues. Used by <Statement> in Blocks.tsx, so articles need no change.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { headingId, textOf } from "@/components/blog/headings";
import { goldAction, quietAction, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";

export type StatementRow = [ReactNode, ReactNode?, ReactNode?, string?];
export interface StatementProps {
  title: ReactNode;
  sub?: ReactNode;
  cols?: [string, string];
  rows: StatementRow[];
}

/** Fewer names than this is not worth a test. */
const ENOUGH = 6;
/** A layout to learn by heart, not a one off working that is set out like one. */
const LAYOUT = /statement|account|journal/i;
const num = "tabular-nums whitespace-nowrap text-right";
const rule = "1px solid rgba(255, 255, 255, 0.35)";
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Lines a student has to know: a name with a figure, not a heading and not the final total. */
const testable = (rows: StatementRow[]) =>
  rows.flatMap(([label, a, b, style = ""], k) => (textOf(label).trim() && (a || b) && !/[ht]/.test(style) ? [k] : []));

/** Lines missed on this visit. Storage can be blocked: the test still works without it. */
function readMissed(key: string): number[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}
function saveMissed(key: string, missed: number[]) {
  try {
    if (missed.length) sessionStorage.setItem(key, JSON.stringify(missed));
    else sessionStorage.removeItem(key);
  } catch {
    // Kept for this view only.
  }
}

type Test = { asked: number[]; open: number[]; missed: number[]; again: boolean };
type NextLayout = { id: string; title: string } | "sheet" | null;

export function StatementTest({ title, sub, cols = ["$", "$"], rows }: StatementProps) {
  const names = testable(rows);
  const path = usePathname();
  const name = textOf(title);
  const id = `layout-${headingId(name)}`;
  const key = `ht-layout:${path}:${name}`;
  const box = useRef<HTMLElement>(null);
  const help = useRef<HTMLParagraphElement>(null);
  const [test, setTest] = useState<Test | null>(null);
  const [left, setLeft] = useState<number[]>([]);
  const [won, setWon] = useState<{ again: boolean; count: number; next: NextLayout } | null>(null);
  const started = useRef(false);

  // The table grows a little so each line is big enough to tap, so go back to its top.
  useEffect(() => {
    if (!test || !started.current) return;
    started.current = false;
    box.current?.scrollIntoView({ block: "start" });
    help.current?.focus({ preventScroll: true });
  }, [test]);

  const start = (asked: number[], again = false) => {
    started.current = true;
    setWon(null);
    setTest({ asked, open: [], missed: [], again });
  };
  /** Open a hidden name; tap an open one to mark it as missed, or to take the mark off. */
  const tap = (k: number) =>
    setTest((t) => {
      if (!t) return t;
      if (!t.open.includes(k)) return { ...t, open: [...t.open, k] };
      return { ...t, missed: t.missed.includes(k) ? t.missed.filter((x) => x !== k) : [...t.missed, k] };
    });
  const finish = () => {
    if (!test) return;
    const missed = names.filter((k) => test.missed.includes(k));
    saveMissed(key, missed);
    setLeft(missed);
    setTest(null);
    if (missed.length) return;
    const all = [...document.querySelectorAll<HTMLElement>("[data-layout-test]")];
    const after = all[all.findIndex((f) => f === box.current) + 1];
    const next: NextLayout = after
      ? { id: after.id, title: after.dataset.layoutTest ?? "" }
      : path.endsWith("igcse-o-level-accounting-formats")
        ? "sheet"
        : null;
    setWon({ again: test.again, count: test.asked.length, next });
  };

  const canTest = names.length >= ENOUGH && LAYOUT.test(name);
  const done = !!test && test.asked.every((k) => test.open.includes(k));

  return (
    <figure ref={box} id={canTest ? id : undefined} data-layout-test={canTest ? name : undefined} className="mt-7 max-w-[560px] scroll-mt-28">
      {test && (
        <p ref={help} tabIndex={-1} className="mb-4 text-base text-muted-foreground outline-none">
          Say the name, then tap to check. Got it wrong? Tap it again.
        </p>
      )}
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
            const asked = test?.asked.includes(k);
            return (
              <tr key={k}>
                <td className={cn(asked ? "py-0 pr-2" : "py-1 pr-2", head && "pt-3 font-semibold text-foreground", style.includes("i") && "pl-5", total && "font-bold text-foreground")}>
                  {test && asked ? (
                    <Line label={label} open={test.open.includes(k)} missed={test.missed.includes(k)} onTap={() => tap(k)} />
                  ) : (
                    label
                  )}
                </td>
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

      {canTest && (
        <div className="mt-4">
          <div aria-live="polite">
            {done && <p className="mb-4 text-base text-foreground">{test.missed.length ? `${test.missed.length} missed.` : "Tap any you missed."}</p>}
            {won && (
              <p className="mb-2 text-base text-foreground">
                {won.again ? `You got ${won.count === 1 ? "that one" : `all ${won.count}`} this time.` : `All ${won.count} from memory.`}
              </p>
            )}
          </div>

          {done && (
            <div className="flex flex-wrap items-center gap-3">
              {test.missed.length > 0 ? (
                <>
                  <button type="button" onClick={() => start(names.filter((k) => test.missed.includes(k)), true)} className={goldAction}>
                    {test.missed.length === 1 ? "Try that one again" : `Try those ${test.missed.length} again`}
                  </button>
                  <button type="button" onClick={finish} className={quietAction}>
                    Done
                  </button>
                </>
              ) : (
                <button type="button" onClick={finish} className={goldAction}>
                  I knew them all
                </button>
              )}
            </div>
          )}

          {test && !done && (
            <button type="button" onClick={() => setTest(null)} className={textAction}>
              Show all the names
            </button>
          )}

          {won?.next && (
            <p className="mb-2">
              <Link
                prefetch={false}
                href={won.next === "sheet" ? "/tools/accounting-formats" : `#${won.next.id}`}
                className={cn("inline-flex min-h-11 items-center text-base font-semibold text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-current", focus)}
              >
                {won.next === "sheet" ? "Print them all" : `Try the next one: ${won.next.title}`}
              </Link>
            </p>
          )}

          {!test && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {left.length > 0 && (
                <button type="button" onClick={() => start(left, true)} className={quietAction}>
                  {left.length === 1 ? "Try the one you missed" : `Try the ${left.length} you missed`}
                </button>
              )}
              <button
                type="button"
                onClick={() => start(names)}
                className={cn(left.length > 0 || won ? textAction : quietAction)}
              >
                {left.length > 0 || won ? "Test yourself on all of them" : "Hide the names and test yourself"}
              </button>
            </div>
          )}
          <Remember storageKey={key} names={names} onFound={setLeft} />
        </div>
      )}
    </figure>
  );
}

/** Reads what was missed earlier in this visit, once the page is running. */
function Remember({ storageKey, names, onFound }: { storageKey: string; names: number[]; onFound: (v: number[]) => void }) {
  useEffect(() => {
    const was = readMissed(storageKey).filter((k) => names.includes(k));
    if (was.length) onFound(was);
    // Only on arrival: later changes come from the test itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/** One line under test. The name keeps its place while hidden, so opening it moves nothing. */
function Line({ label, open, missed, onTap }: { label: ReactNode; open: boolean; missed: boolean; onTap: () => void }) {
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={open ? undefined : "Hidden line, tap to show"}
      aria-pressed={open ? missed : undefined}
      className={cn("relative flex min-h-11 w-full items-center rounded-md py-1 text-left", focus)}
    >
      <span className={open ? "text-foreground" : "invisible"}>
        {label}
        {missed && (
          <>
            <span aria-hidden className="ml-2 inline-block h-2 w-2 rounded-full bg-gold align-middle" />
            <span className="sr-only">, missed</span>
          </>
        )}
      </span>
      {!open && <span aria-hidden className="absolute inset-x-0 inset-y-2 rounded-md bg-white/[0.07]" />}
    </button>
  );
}
