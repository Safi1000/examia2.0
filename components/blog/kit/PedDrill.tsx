"use client";

/**
 * "Now you try one" in the PED article: a sum to work out, and a check that names the mistake.
 * The questions and the checking are plain sums in components/tools/calc.ts.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sum } from "@/components/blog/kit/Blocks";
import { PED_FIRST, pedQuestion, pedSlip, type PedQuestion, type PedSlip } from "@/components/tools/calc";
import { NumberField, fmt, goldAction, num, quietAction, textAction } from "@/components/tools/ToolBits";
import { cn } from "@/lib/cn";

const money = (n: number) => n.toFixed(2);
/** 20 as "+20%", minus 10 as "−10%". */
const pct = (n: number) => `${n > 0 ? "+" : "−"}${fmt(Math.abs(n), 1)}%`;
const minus = (n: number) => (n < 0 ? `−${fmt(-n)}` : fmt(n));

/** A sum that never breaks in the middle on a phone. */
const whole = (sum: string) => sum.replace(/ /g, "\u00a0");
/** The first step of the working, also the hint when nothing more exact can be said. */
const firstStep = ({ p0, p1 }: PedQuestion) => whole(`${p1 < p0 ? "−" : ""}${money(Math.abs(p1 - p0))} ÷ ${money(p0)} × 100`);
const secondStep = ({ q0, q1 }: PedQuestion) => whole(`${q1 < q0 ? "−" : ""}${fmt(Math.abs(q1 - q0))} ÷ ${fmt(q0)} × 100`);

function says(q: PedQuestion, slip: Exclude<PedSlip, "right">): string {
  if (slip === "upside-down") return "That is the formula upside down. Quantity goes on top.";
  if (slip === "new-base") return "You divided by the new figure. Always divide by the original one.";
  if (slip === "percent") return "PED is a plain number, not a percentage.";
  return `Not quite. Start with the price: ${firstStep(q)}.`;
}

export function PedDrill() {
  const [q, setQ] = useState<PedQuestion>(PED_FIRST);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<PedSlip | "empty" | null>(null);
  /** What they typed had its minus sign. */
  const [signed, setSigned] = useState(false);
  const [missed, setMissed] = useState(false);
  const [working, setWorking] = useState(false);
  const [row, setRow] = useState(0);
  const ask = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const el = ask.current;
    if (el && el.getBoundingClientRect().top < 88) el.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  }, [q]);

  const right = result === "right";
  const over = right || working;
  const wrong = result !== null && result !== "empty" && result !== "right" ? result : null;

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (over) return;
    const n = num(value);
    if (n === null) return setResult("empty");
    const slip = pedSlip(q, n);
    setSigned(n < 0);
    setResult(slip);
    if (slip === "right") setRow((r) => (missed ? 0 : r + 1));
    else {
      setMissed(true);
      setRow(0);
    }
  };
  const another = () => {
    moved.current = true;
    setQ((was) => pedQuestion(was, Math.random));
    setValue("");
    setResult(null);
    setMissed(false);
    setWorking(false);
  };

  const [up, down] = [q.p1 > q.p0, q.q1 < q.q0];
  const [pp, qp] = [((q.p1 - q.p0) / q.p0) * 100, ((q.q1 - q.q0) / q.q0) * 100];

  return (
    <div className="mt-5">
      <p ref={ask} tabIndex={-1} className="scroll-mt-28 text-lg leading-[1.75] text-foreground outline-none">
        The price of a {q.thing} {up ? "rises" : "falls"} from ${money(q.p0)} to ${money(q.p1)}. Sales {down ? "fall" : "rise"} from {fmt(q.q0)} to {fmt(q.q1)} a day. What is the PED?
      </p>
      <form onSubmit={check} noValidate className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="w-full sm:w-44">
          <NumberField label="Your answer" value={value} onChange={setValue} allowNegative />
        </div>
        {!over && (
          <button type="submit" className={goldAction}>
            Check my answer
          </button>
        )}
      </form>

      <div aria-live="polite">
        {result && (
          <p className="mt-5 text-lg leading-relaxed text-foreground">
            {result === "empty"
              ? "Type a number, such as 1.5."
              : right
                ? `Right. PED is ${minus(q.ped)}, so demand is price ${Math.abs(q.ped) > 1 ? "elastic" : "inelastic"}.${signed ? "" : " Write the minus sign: PED is almost always negative."}`
                : wrong && says(q, wrong)}
          </p>
        )}
        {working && (
          <Sum
            rows={[
              [`Price: ${firstStep(q)}`, pct(pp)],
              [`Quantity demanded: ${secondStep(q)}`, pct(qp)],
            ]}
            total={[`PED = ${minus(qp)} ÷ ${minus(pp)}`, minus(q.ped)]}
          />
        )}
        {right && row >= 3 && <p className="mt-3 text-lg text-foreground">Three in a row. Now try real exam ones.</p>}
      </div>

      {wrong && !working && (
        <button type="button" onClick={() => setWorking(true)} className={cn("mt-1", textAction)}>
          Show the working
        </button>
      )}
      {over && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {right && row >= 3 && (
            <Link href="#try-one" className={goldAction}>
              Try a real exam question
            </Link>
          )}
          <button type="button" onClick={another} className={quietAction}>
            Another one
          </button>
        </div>
      )}
    </div>
  );
}
