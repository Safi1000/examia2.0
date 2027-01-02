"use client";

import { useState } from "react";
import { track } from "@/lib/landing";
import { CRASH_COURSE } from "@/lib/crash-course";

/**
 * Three answers that look right. The visitor says whether Cambridge would accept each.
 *
 * Where each one comes from:
 *   COGS      0452 examiner report, March 2022: "it is not acceptable to use 'COGS'"
 *   Bank      0452 examiner report, March 2023, Paper 2 question 3(a)
 *   Decision  0452/22 mark scheme, June 2026, question 5(d): two marks at most for each side,
 *             and one for the recommendation
 * Meta hears only that somebody finished. Never what they answered.
 */
const ITEMS = [
  { task: "Income statement", lines: [["COGS", "45 000"]], why: "The number is right. The words are not. Write cost of goods sold, in full." },
  { task: "Ledger account", lines: [["Bank transfer from customer", "500"]], why: "Right amount, right side. But the detail has to be the account name: Bank." },
  { task: "Should Priya take a partner? [5]", lines: [["Two good points", ""], ["Two bad points", ""]], why: "That is four marks. The fifth is for your decision, and there isn't one here." },
];

const button =
  "inline-flex min-h-14 flex-1 items-center justify-center rounded-full border border-hairline-strong bg-white/[0.05] px-6 text-lg font-semibold text-ink transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-white/[0.1] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function CrashCheck() {
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<Array<"yes" | "no">>([]);
  const item = ITEMS[at];
  const answer = said[at];
  const last = at === ITEMS.length - 1;
  const caught = said.filter((s) => s === "no").length;

  const say = (s: "yes" | "no") => {
    setSaid((old) => [...old, s]);
    if (last) track("crash_course_check_done", { ...CRASH_COURSE });
  };

  return (
    <div className="mx-auto max-w-xl">
      <div className="cc-paper" data-marked={answer ? "" : undefined} key={at}>
        <p className="cc-task">{item.task}</p>
        {item.lines.map(([words, amount]) => (
          <p key={words} className="cc-line">
            <span>{words}</span>
            <span>{amount}</span>
          </p>
        ))}
        {answer && (
          <svg aria-hidden className="cc-cross" viewBox="0 0 40 40" fill="none" stroke="#b4472f" strokeWidth="4" strokeLinecap="round">
            <path d="M8 7 C 15 14, 24 24, 32 33" pathLength={1} />
            <path d="M33 6 C 25 14, 16 24, 7 33" pathLength={1} />
          </svg>
        )}
      </div>

      <div className="mt-6 min-h-[10.5rem]" aria-live="polite">
        {!answer ? (
          <div className="flex gap-3">
            <button type="button" className={button} onClick={() => say("yes")}>
              Yes
            </button>
            <button type="button" className={button} onClick={() => say("no")}>
              No
            </button>
          </div>
        ) : (
          <div className="cc-why text-center">
            <p className="text-balance text-lg leading-relaxed text-body">
              <span className="font-semibold text-ink">{answer === "no" ? "You caught it. " : "It wouldn't. "}</span>
              {item.why}
            </p>
            {last ? (
              <p className="mt-4 text-xl font-bold text-ink">{caught === 3 ? "You caught all three. Now do it in a full paper." : `You caught ${caught} of 3. I check for these every Saturday.`}</p>
            ) : (
              <button type="button" className={`${button} mt-5 w-full sm:w-auto sm:px-10`} onClick={() => setAt(at + 1)}>
                Next answer
              </button>
            )}
          </div>
        )}
      </div>

      <p className="flex justify-center gap-2">
        <span className="sr-only">{`Answer ${at + 1} of ${ITEMS.length}`}</span>
        {ITEMS.map((x, i) => (
          <span key={x.task} aria-hidden className={`h-2 w-2 rounded-full ${i < said.length ? "bg-gold" : i === at ? "bg-ink" : "bg-white/20"}`} />
        ))}
      </p>
    </div>
  );
}
