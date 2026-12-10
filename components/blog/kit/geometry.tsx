/**
 * Shared drawing for the article diagram kit (components/blog/kit).
 * One fixed 360 x 250 canvas, so every diagram has the same size, axes and
 * line weights. The original curves are grey, whatever changes is gold.
 * Used by server diagrams (Diagrams.tsx) and the client step builder.
 */
import type { ReactNode } from "react";

export const W = 360;
export const H = 250;
export const OX = 44; // origin x
export const OY = 214; // origin y
export const TOP = 22;
export const RIGHT = 338;
const MAX_X = 318; // curve ends stop here so their labels fit

export type Pt = [number, number];
export type Seg = [Pt, Pt];

export const C = {
  gold: "var(--color-gold)",
  ink: "var(--color-foreground)",
  grey: "#8a939b", // original curves: 3:1 on the article background
  faint: "var(--color-faint)",
  onGold: "#1b1e21",
};

/** Trim a line so it starts right of the price axis and ends before the label room. */
function clip([[x1, y1], [x2, y2]]: Seg): Seg {
  const m = (y2 - y1) / (x2 - x1);
  if (x1 < OX + 10) { y1 = y1 + (OX + 10 - x1) * m; x1 = OX + 10; }
  if (x2 > MAX_X) { y2 = y2 - (x2 - MAX_X) * m; x2 = MAX_X; }
  return [[x1, y1], [x2, y2]];
}

/** The curve that slopes down (demand, AD), moved right by dx. */
export const down = (dx = 0): Seg => clip([[86 + dx, 52], [276 + dx, 190]]);
/** The curve that slopes up (supply, SRAS), moved right by dx. */
export const up = (dx = 0): Seg => clip([[86 + dx, 190], [276 + dx, 52]]);

export function cross(a: Seg, b: Seg): Pt {
  const [[x1, y1], [x2, y2]] = a;
  const [[x3, y3], [x4, y4]] = b;
  const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
}

/** x on a segment at a given y. */
export const xAt = ([[x1, y1], [x2, y2]]: Seg, y: number) => x1 + ((y - y1) * (x2 - x1)) / (y2 - y1);

export function Txt({ x, y, children, color = C.ink, anchor = "start", size = 13, weight = 600 }: {
  x: number; y: number; children: ReactNode; color?: string; anchor?: "start" | "middle" | "end"; size?: number; weight?: number;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} style={{ fill: color }}>
      {children}
    </text>
  );
}

export function Line({ seg, color = C.grey, width = 2.4 }: { seg: Seg; color?: string; width?: number }) {
  return (
    <line x1={seg[0][0]} y1={seg[0][1]} x2={seg[1][0]} y2={seg[1][1]} strokeWidth={width} strokeLinecap="round" style={{ stroke: color }} />
  );
}

export function Axes({ x = "Quantity", y = "Price" }: { x?: string; y?: string }) {
  return (
    <g>
      <path d={`M${OX} ${TOP} V${OY} H${RIGHT}`} fill="none" strokeWidth={1.8} strokeLinecap="round" style={{ stroke: C.ink }} />
      <Txt x={OX + 8} y={TOP + 4} color={C.faint} size={12} weight={500}>{y}</Txt>
      <Txt x={RIGHT} y={OY + 18} color={C.faint} size={12} weight={500} anchor="end">{x}</Txt>
      <Txt x={OX - 6} y={OY + 14} color={C.faint} size={12} weight={500} anchor="end">O</Txt>
    </g>
  );
}

/** Dotted lines from a crossing point to both axes, with its two labels. */
export function Eq({ p, pl, ql, color = C.ink }: { p: Pt; pl: string; ql: string; color?: string }) {
  return (
    <g>
      <path d={`M${OX} ${p[1]} H${p[0]} V${OY}`} fill="none" strokeWidth={1.2} strokeDasharray="3 4" opacity={0.85} style={{ stroke: color }} />
      <circle cx={p[0]} cy={p[1]} r={4} style={{ fill: color }} />
      <Txt x={OX - 6} y={p[1] + 4} color={color} size={12} anchor="end">{pl}</Txt>
      <Txt x={p[0]} y={OY + 18} color={color} size={12} anchor="middle">{ql}</Txt>
    </g>
  );
}

/** Name at the far end of a curve: below-right for a falling curve, above for a rising one. */
export function CurveName({ seg, name, color = C.ink }: { seg: Seg; name: string; color?: string }) {
  const [, [x, y]] = seg;
  const rising = seg[1][1] < seg[0][1];
  return rising
    ? <Txt x={x - 4} y={y - 8} color={color} weight={700}>{name}</Txt>
    : <Txt x={x + 6} y={y + 4} color={color} weight={700}>{name}</Txt>;
}

export function ArrowDefs({ id }: { id: string }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={7} markerHeight={7} orient="auto">
        <path d="M0 0L10 5L0 10z" style={{ fill: C.gold }} />
      </marker>
    </defs>
  );
}

export function Arrow({ from, to, id }: { from: Pt; to: Pt; id: string }) {
  return <path d={`M${from[0]} ${from[1]} L${to[0]} ${to[1]}`} strokeWidth={2} markerEnd={`url(#${id})`} style={{ stroke: C.gold }} />;
}

export function Badge({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={11} style={{ fill: C.gold }} />
      <Txt x={x} y={y + 4.5} color={C.onGold} size={12} weight={800} anchor="middle">{n}</Txt>
    </g>
  );
}

/** Which curve moves and which way, from "down-right", "up-left" and so on. */
export type Shift = "down-right" | "down-left" | "up-right" | "up-left";
export const SHIFT_BY = 52;
export function shifted(shift?: Shift) {
  const dir = shift?.endsWith("left") ? -1 : 1;
  const moveDown = shift?.startsWith("down");
  const moveUp = shift?.startsWith("up");
  return {
    d1: down(), s1: up(),
    d2: moveDown ? down(dir * SHIFT_BY) : null,
    s2: moveUp ? up(dir * SHIFT_BY) : null,
    dir,
  };
}
