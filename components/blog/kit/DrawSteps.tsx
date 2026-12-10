"use client";

/**
 * "Tap through and watch it build": the exam diagram drawn one step at a time.
 * The whole list of steps is always in the page (in a details block), so it
 * still reads with JavaScript off and Google sees every step.
 *
 * In an article: <DrawSteps />, or <DrawSteps shift="up-left" />, or with
 * x, y, down, up names for AD and AS. steps={[...8 lines]} replaces the
 * wording; **word** makes a word bold.
 */
import { useId, useState, type ReactNode } from "react";
import {
  Arrow, ArrowDefs, Axes, C, CurveName, Eq, H, Line, OX, TOP, Txt, W, cross, shifted, type Shift,
} from "./geometry";

function bold(s: string): ReactNode[] {
  return s.split("**").map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-foreground">{part}</strong> : part));
}

export function DrawSteps({ shift = "down-right", x = "Quantity", y = "Price", down: dn = "D", up: un = "S", steps }: {
  shift?: Shift; x?: string; y?: string; down?: string; up?: string; steps?: string[];
}) {
  const id = "k" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [i, setI] = useState(0);
  const { d1, s1, d2, s2, dir } = shifted(shift);
  const isDown = shift.startsWith("down");
  const e1 = cross(d1, s1);
  const e2 = d2 ? cross(d2, s1) : cross(d1, s2!);
  const moved = (d2 ?? s2)!;
  const newName = `${isDown ? dn : un}2`;
  const P = y.toLowerCase().startsWith("price level") ? "PL" : "P";
  const Q = x.toLowerCase().includes("gdp") ? "Y" : "Q";

  const words = steps?.length === 8 ? steps : [
    `Draw two axes. Label **${y}** up the side and **${x}** along the bottom. Mark O.`,
    `Draw the curve that slopes down. Label it **${dn}1**.`,
    `Draw the curve that slopes up, crossing ${dn}1 near the middle. Label it **${un}1**.`,
    `Dotted lines from the crossing to **${P}1** and **${Q}1**.`,
    `Decide which curve the event moves. Buyers: ${dn}. Sellers or costs: ${un}.`,
    `Decide the way. More at every price: right. Less: left.`,
    `Draw the new curve parallel to the old one. Label it **${newName}**.`,
    `Dotted lines to the new crossing: **${P}2** and **${Q}2**. Done.`,
  ];
  const layers: ReactNode[] = [
    <Axes key="a" x={x} y={y} />,
    <g key="d"><Line seg={d1} /><CurveName seg={d1} name={`${dn}1`} /></g>,
    <g key="s"><Line seg={s1} /><CurveName seg={s1} name={`${un}1`} /></g>,
    <Eq key="e1" p={e1} pl={`${P}1`} ql={`${Q}1`} />,
    <Txt key="which" x={OX + 150} y={TOP + 6} color={C.gold} anchor="middle">{isDown ? `Buyers? ${dn} moves.` : `Sellers? ${un} moves.`}</Txt>,
    <Arrow key="way" id={id} from={[e1[0] - (dir > 0 ? 70 : 24), isDown ? 92 : 150]} to={[e1[0] - (dir > 0 ? 40 : 54), isDown ? 92 : 150]} />,
    <g key="new"><Line seg={moved} color={C.gold} width={2.8} /><CurveName seg={moved} name={newName} color={C.gold} /></g>,
    <Eq key="e2" p={e2} pl={`${P}2`} ql={`${Q}2`} color={C.gold} />,
  ];
  const last = words.length - 1;

  return (
    <div className="mt-8">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Diagram after step ${i + 1} of 8`} className="block h-auto w-full max-w-[560px] font-display">
        <ArrowDefs id={id} />
        {/* The "which curve" note only shows on its own step. */}
        {layers.map((l, k) => (k <= i && !(k === 4 && i > 4) ? <g key={k} className={k === i ? "kit-in" : undefined}>{l}</g> : null))}
      </svg>
      <div className="mt-3 flex min-h-[84px] items-start gap-3.5" aria-live="polite">
        <span className="grid size-[34px] flex-none place-items-center rounded-full bg-gold text-[15px] font-extrabold text-on-brand">{i + 1}</span>
        <p className="mt-1 text-lg leading-normal text-foreground">{bold(words[i])}</p>
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setI((v) => Math.max(0, v - 1))}
          disabled={i === 0}
          aria-label="Previous step"
          className="min-h-11 rounded-full border border-hairline-strong px-5 text-[15px] font-semibold text-foreground transition-opacity disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => setI((v) => (v === last ? 0 : v + 1))}
          className="min-h-11 rounded-full bg-gold px-5 text-[15px] font-semibold text-on-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          {i === last ? "Start again" : "Next step"}
        </button>
        <span className="ml-auto flex gap-1.5" aria-hidden="true">
          {words.map((_, k) => <i key={k} className={`size-[7px] rounded-full ${k <= i ? "bg-gold" : "bg-[#5a636b]"}`} />)}
        </span>
      </div>
      <details className="mt-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-[15px] text-faint">See all eight steps as a list</summary>
        <ol className="mt-1 list-decimal space-y-1.5 pl-6 text-[16px] leading-relaxed text-body">
          {words.map((w, k) => <li key={k}>{bold(w)}</li>)}
        </ol>
      </details>
    </div>
  );
}
