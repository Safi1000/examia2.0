/**
 * Economics diagrams for articles, drawn the way they must look on the exam
 * script. Server rendered SVG: no script, visible to Google and to readers
 * with JavaScript off. Original curves grey, the change gold.
 *
 * In an article (.mdx):
 *   <Cross />                                    demand and supply, crossing
 *   <Cross shift="down-right" p1="$3" q1="600" p2="$4" q2="800" />
 *   <Cross x="Real GDP" y="Price level" down="AD" up="SRAS" shift="up-left" />
 *   <Cross gap />                                surplus above, shortage below
 *   <Cross control="max" />                      maximum price and the shortage
 *   <Cross shift="up-left" marks />              the 4 mark scheme, numbered
 *   <MoveVsShift />  <FourShifts />  <PPC shift="out" points="A:in B:on C:out" />
 */
import { useId, type ReactNode } from "react";
import {
  Arrow, ArrowDefs, Axes, Badge, C, CurveName, Eq, H, Line, OX, OY, RIGHT, Txt, W,
  cross, shifted, xAt, type Pt, type Shift,
} from "./geometry";

const safeId = (s: string) => "k" + s.replace(/[^a-zA-Z0-9]/g, "");

function Figure({ label, caption, children }: { label: string; caption?: ReactNode; children: ReactNode }) {
  return (
    <figure className="mt-8">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full max-w-[560px] font-display">
        {children}
      </svg>
      {caption ? <figcaption className="mt-2 text-[15px] leading-relaxed text-faint">{caption}</figcaption> : null}
    </figure>
  );
}

type CrossProps = {
  x?: string; y?: string;
  down?: string; up?: string;
  shift?: Shift;
  p1?: string; q1?: string; p2?: string; q2?: string;
  gap?: boolean; high?: string; low?: string;
  control?: "max" | "min"; controlLabel?: string;
  marks?: boolean;
  caption?: ReactNode; label?: string;
};

/** The two curve market diagram: demand and supply, AD and AS, labour, currency. */
export function Cross({
  x = "Quantity", y = "Price", down: dn = "D", up: un = "S", shift,
  p1, q1, p2, q2, gap, high, low, control, controlLabel, marks, caption, label,
}: CrossProps) {
  const id = safeId(useId());
  const { d1, s1, d2, s2, dir } = shifted(shift);
  const e1 = cross(d1, s1);
  const e2 = d2 ? cross(d2, s1) : s2 ? cross(d1, s2) : null;
  const n = (base: string, k: 1 | 2) => (shift ? `${base}${k}` : base);
  const P = y.toLowerCase().startsWith("price level") ? "PL" : y.toLowerCase().startsWith("wage") ? "W" : "P";
  const Q = x.toLowerCase().includes("gdp") || x.toLowerCase().includes("output") ? "Y" : "Q";

  const parts: ReactNode[] = [];
  // Surplus and shortage bars, or a price control line.
  const bar = (yy: number, kind: "Surplus" | "Shortage", text?: string) => {
    const a = xAt(d1, yy), b = xAt(s1, yy);
    return (
      <g key={kind + yy}>
        <line x1={OX} y1={yy} x2={Math.max(a, b)} y2={yy} strokeWidth={1} strokeDasharray="3 4" style={{ stroke: C.faint }} />
        <line x1={a} y1={yy} x2={b} y2={yy} strokeWidth={5} strokeLinecap="round" style={{ stroke: kind === "Surplus" ? C.gold : C.ink }} opacity={kind === "Surplus" ? 0.9 : 0.75} />
        <Txt x={(a + b) / 2} y={kind === "Surplus" ? yy - 9 : yy + 20} color={kind === "Surplus" ? C.gold : C.ink} anchor="middle" size={12} weight={700}>{kind}</Txt>
        {text ? <Txt x={OX - 6} y={yy + 4} color={C.faint} size={12} anchor="end">{text}</Txt> : null}
      </g>
    );
  };
  if (gap) parts.push(bar(e1[1] - 38, "Surplus", high), bar(e1[1] + 38, "Shortage", low));
  if (control) {
    const yy = control === "max" ? e1[1] + 38 : e1[1] - 38;
    parts.push(
      <g key="ctl">
        <line x1={OX} y1={yy} x2={RIGHT - 24} y2={yy} strokeWidth={2.4} style={{ stroke: C.gold }} />
        {/* A minimum sits above the crossing, where the supply line runs over the bar: its name goes underneath. */}
        <Txt x={RIGHT - 24} y={control === "max" ? yy - 7 : yy + 17} color={C.gold} anchor="end" size={12} weight={700}>{controlLabel ?? (control === "max" ? "Maximum price" : "Minimum price")}</Txt>
      </g>,
      bar(yy, control === "max" ? "Shortage" : "Surplus"),
    );
  }

  const auto = `${dn} and ${un} diagram${shift ? `: ${shift.startsWith("down") ? dn : un} shifts ${dir > 0 ? "right" : "left"}` : ""}${gap ? ", with a surplus above and a shortage below the equilibrium" : ""}${control ? `, with a ${control === "max" ? "maximum" : "minimum"} price` : ""}`;

  return (
    <Figure label={label ?? auto} caption={caption}>
      <ArrowDefs id={id} />
      <Axes x={x} y={y} />
      <Line seg={d1} />
      <Line seg={s1} />
      <CurveName seg={d1} name={n(dn, 1)} />
      <CurveName seg={s1} name={n(un, 1)} />
      {d2 ? <><Line seg={d2} color={C.gold} width={2.8} /><CurveName seg={d2} name={`${dn}2`} color={C.gold} /></> : null}
      {s2 ? <><Line seg={s2} color={C.gold} width={2.8} /><CurveName seg={s2} name={`${un}2`} color={C.gold} /></> : null}
      {parts}
      <Eq p={e1} pl={p1 ?? (shift ? `${P}1` : P)} ql={q1 ?? (shift ? `${Q}1` : Q)} color={shift ? C.ink : C.gold} />
      {e2 ? <Eq p={e2} pl={p2 ?? `${P}2`} ql={q2 ?? `${Q}2`} color={C.gold} /> : null}
      {shift && !marks ? (
        <Arrow id={id} from={[e1[0] - (dir > 0 ? 70 : 24), (shift.startsWith("down") ? 92 : 150)]} to={[e1[0] - (dir > 0 ? 40 : 54), (shift.startsWith("down") ? 92 : 150)]} />
      ) : null}
      {marks && e2 ? (
        <>
          <Badge x={OX + 18} y={OY - 16} n={1} />
          <Badge x={d1[0][0] - 14} y={d1[0][1] - 12} n={2} />
          <Badge x={((d2 ?? s2)![0][0] + (d2 ?? s2)![1][0]) / 2 + 22} y={((d2 ?? s2)![0][1] + (d2 ?? s2)![1][1]) / 2 + (d2 ? -16 : 16)} n={3} />
          <Badge x={e2[0] + 16} y={e2[1] - 14} n={4} />
        </>
      ) : null}
    </Figure>
  );
}

function Word({ children }: { children: ReactNode }) {
  return <span className="font-semibold text-gold">{children}</span>;
}

/** Small 220 x 180 canvas: a point sliding along one curve, or the whole curve moving right. */
function MiniMove({ shift, curve, id }: { shift: boolean; curve: "demand" | "supply"; id: string }) {
  const isD = curve === "demand";
  const name = isD ? "D" : "S";
  const a: [number, number] = isD ? [56, 34] : [56, 140];
  const b: [number, number] = isD ? [196, 140] : [196, 34];
  const off = shift ? -14 : 0;
  return (
    <svg viewBox="0 0 220 180" role="img" aria-label={shift ? `The whole ${curve} curve moves right` : `A point slides along one ${curve} curve`} className="block h-auto w-full">
      <ArrowDefs id={id} />
      <path d="M30 14 V156 H210" fill="none" strokeWidth={1.6} style={{ stroke: C.ink }} />
      <Txt x={36} y={20} color={C.faint} size={11} weight={500}>P</Txt>
      <Txt x={210} y={172} color={C.faint} size={11} weight={500} anchor="end">Q</Txt>
      {shift ? (
        <>
          <Line seg={[[a[0] + off, a[1]], [b[0] + off - 36, b[1]]]} width={2.2} />
          <Line seg={[[a[0] + off + 44, a[1]], [b[0] + off + 8, b[1]]]} color={C.gold} width={2.6} />
          <Txt x={b[0] + off - 36} y={isD ? b[1] + 14 : b[1] - 6} anchor="middle" size={12} weight={700}>{name}1</Txt>
          <Txt x={b[0] + off + 8} y={isD ? b[1] + 14 : b[1] - 6} anchor="middle" size={12} weight={700} color={C.gold}>{name}2</Txt>
          <Arrow id={id} from={[96, 87]} to={[126, 87]} />
        </>
      ) : (
        <>
          <Line seg={[a, b]} width={2.2} />
          <Txt x={b[0] + 2} y={isD ? b[1] + 8 : b[1] - 6} size={12} weight={700}>{name}</Txt>
          <circle cx={96} cy={isD ? 64 : 110} r={5} style={{ fill: C.grey }} />
          <circle cx={150} cy={isD ? 105 : 69} r={6} style={{ fill: C.gold }} />
          <Arrow id={id} from={[104, isD ? 70 : 104]} to={[140, isD ? 97 : 77]} />
        </>
      )}
    </svg>
  );
}

/** Movement along a curve next to a shift of the curve, with the words to use. */
export function MoveVsShift({ curve = "demand" }: { curve?: "demand" | "supply" }) {
  const id = safeId(useId());
  return (
    <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-6">
      <div>
        <MiniMove shift={false} curve={curve} id={id + "a"} />
        <p className="mt-2 font-semibold text-foreground">Own price changes</p>
        <p className="mt-1 text-[16px] leading-relaxed text-body">Slide <strong className="font-semibold text-foreground">along</strong> the same curve. Say {curve} <Word>extends</Word> or <Word>contracts</Word>.</p>
      </div>
      <div>
        <MiniMove shift curve={curve} id={id + "b"} />
        <p className="mt-2 font-semibold text-foreground">Anything else changes</p>
        <p className="mt-1 text-[16px] leading-relaxed text-body">The <strong className="font-semibold text-foreground">whole curve</strong> moves. Say {curve} <Word>increases</Word> (right) or <Word>decreases</Word> (left).</p>
      </div>
    </div>
  );
}

/** The four single shifts and what each does to price and quantity. */
export function FourShifts({ x, y, down: dn = "D", up: un = "S", downName = "Demand", upName = "Supply", price = "Price", quantity = "quantity" }: {
  x?: string; y?: string; down?: string; up?: string; downName?: string; upName?: string; price?: string; quantity?: string;
}) {
  const items: Array<[Shift, string, string]> = [
    ["down-right", `${downName} increases`, `${price} up, ${quantity} up`],
    ["down-left", `${downName} decreases`, `${price} down, ${quantity} down`],
    ["up-right", `${upName} increases`, `${price} down, ${quantity} up`],
    ["up-left", `${upName} decreases`, `${price} up, ${quantity} down`],
  ];
  return (
    <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 [&_figure]:mt-0">
      {items.map(([s, h, p]) => (
        <div key={s}>
          <Cross x={x} y={y} down={dn} up={un} shift={s} />
          <p className="mt-1 font-semibold text-foreground">{h}</p>
          <p className="mt-0.5 text-[16px] text-body">{p}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Production possibility curve. points: "A:in B:on C:out" places labelled
 * points inside, on or outside the curve. shift: "out" or "in" draws the new
 * curve in gold.
 */
export function PPC({ x = "Consumer goods", y = "Capital goods", shift, points, caption, label }: {
  x?: string; y?: string; shift?: "out" | "in"; points?: string; caption?: ReactNode; label?: string;
}) {
  const id = safeId(useId());
  const arc = (r: number) => {
    const rx = 190 * r, ry = 150 * r;
    return { d: `M${OX} ${OY - ry} A${rx} ${ry} 0 0 1 ${OX + rx} ${OY}`, rx, ry };
  };
  const base = arc(1);
  const moved = shift ? arc(shift === "out" ? 1.15 : 0.8) : null;
  const at = (k: number, r: number) => {
    const a = (Math.PI / 2) * 0.5, rx = 190 * k, ry = 150 * k;
    return [OX + rx * Math.cos(a) * r, OY - ry * Math.sin(a) * r] as [number, number];
  };
  const pts = (points ?? "").split(/\s+/).filter(Boolean).map((t) => {
    const [name, where] = t.split(":");
    const r = where === "in" ? 0.62 : where === "out" ? 1.15 : 1;
    return { name, p: at(1, r), out: where === "out" };
  });
  const auto = `Production possibility curve${shift ? `, shifting ${shift}wards` : ""}${pts.length ? `, with points ${pts.map((q) => q.name).join(", ")}` : ""}`;
  return (
    <Figure label={label ?? auto} caption={caption}>
      <ArrowDefs id={id} />
      <Axes x={x} y={y} />
      <path d={base.d} fill="none" strokeWidth={2.4} strokeLinecap="round" style={{ stroke: moved ? C.grey : C.ink }} />
      <Txt x={OX + base.rx - 10} y={OY - 14} anchor="end" weight={700}>{moved ? "PPC1" : "PPC"}</Txt>
      {moved ? (
        <>
          <path d={moved.d} fill="none" strokeWidth={2.8} strokeLinecap="round" style={{ stroke: C.gold }} />
          <Txt x={Math.min(OX + moved.rx + 4, RIGHT)} y={OY - 8} color={C.gold} weight={700} anchor={OX + moved.rx + 30 > RIGHT ? "end" : "start"}>PPC2</Txt>
          <Arrow id={id} from={at(shift === "out" ? 1 : 1.0, shift === "out" ? 1.04 : 0.96)} to={at(1, shift === "out" ? 1.12 : 0.84)} />
        </>
      ) : null}
      {pts.map((q) => (
        <g key={q.name}>
          <circle cx={q.p[0]} cy={q.p[1]} r={5} style={{ fill: q.out ? C.gold : C.ink }} />
          <Txt x={q.p[0] + 9} y={q.p[1] - 7} color={q.out ? C.gold : C.ink} weight={700}>{q.name}</Txt>
        </g>
      ))}
    </Figure>
  );
}

type Kind = "perfectly-inelastic" | "inelastic" | "unitary" | "elastic" | "perfectly-elastic";

const ELASTIC_NOTE: Record<Kind, string> = {
  "perfectly-inelastic": "= 0",
  inelastic: "between 0 and 1",
  unitary: "= 1",
  elastic: "greater than 1",
  "perfectly-elastic": "= infinity",
};

/** One small elasticity panel: the curve, the same price rise, and how far quantity moves. */
function ElasticPanel({ kind, curve }: { kind: Kind; curve: "demand" | "supply" }) {
  const isD = curve === "demand";
  const name = isD ? "D" : "S";
  const y1 = 150, y2 = 106; // P1, then the higher P2
  // Curve as a list of points, and quantity (x) at a given price (y).
  let pts: Array<[number, number]> = [];
  let qAt: (y: number) => number | null = () => null;
  if (kind === "perfectly-inelastic") { pts = [[190, 40], [190, 200]]; qAt = () => 190; }
  else if (kind === "perfectly-elastic") { pts = [[60, 128], [320, 128]]; qAt = () => null; }
  else if (kind === "unitary" && isD) {
    const k = 13000; // price height x quantity width stays the same
    for (let q = 62; q <= 290; q += 6) pts.push([OX + q, OY - k / q]);
    qAt = (y) => OX + k / (OY - y);
  } else {
    // Straight lines: steep for inelastic, flat for elastic; supply mirrors demand. Unitary supply runs through the origin.
    const seg: [Pt, Pt] =
      kind === "unitary" ? [[OX + 8, OY - 8], [300, 48]]
      : kind === "inelastic" ? (isD ? [[160, 36], [212, 200]] : [[160, 200], [212, 36]])
      : isD ? [[60, 70], [320, 178]] : [[60, 178], [320, 70]];
    pts = seg;
    qAt = (y) => xAt(seg, y);
  }
  const path = "M" + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L");
  const q1 = qAt(y1), q2 = qAt(y2);
  const flat = kind === "perfectly-elastic";
  const close = q1 !== null && q2 !== null && Math.abs(q2 - q1) > 0.5 && Math.abs(q2 - q1) < 26;
  const same = q1 !== null && q2 !== null && Math.abs(q2 - q1) <= 0.5;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${kind.replace("-", " ")} ${curve}: ${isD ? "PED" : "PES"} ${ELASTIC_NOTE[kind]}`} className="block h-auto w-full font-display">
      <Axes />
      <path d={path} fill="none" strokeWidth={2.6} strokeLinecap="round" style={{ stroke: C.ink }} />
      <Txt x={pts[pts.length - 1][0] + (flat ? -2 : 6)} y={pts[pts.length - 1][1] + (flat ? -8 : isD ? 4 : 10)} anchor={flat ? "end" : "start"} weight={700}>{name}</Txt>
      {flat ? (
        <Eq p={[200, 128]} pl="P" ql="Q" />
      ) : (
        <>
          {q1 !== null ? <Eq p={[q1, y1]} pl="P1" ql={close || same ? "" : "Q1"} /> : null}
          {q2 !== null ? <Eq p={[q2, y2]} pl="P2" ql={close ? "" : same ? "Q" : "Q2"} color={C.gold} /> : null}
          {close && q1 !== null && q2 !== null ? (
            <>
              <Txt x={Math.min(q1, q2) - 3} y={OY + 18} size={12} anchor="end" color={q2 < q1 ? C.gold : C.ink}>{q2 < q1 ? "Q2" : "Q1"}</Txt>
              <Txt x={Math.max(q1, q2) + 3} y={OY + 18} size={12} color={q2 < q1 ? C.ink : C.gold}>{q2 < q1 ? "Q1" : "Q2"}</Txt>
            </>
          ) : null}
          {q1 !== null && q2 !== null && Math.abs(q2 - q1) > 6 ? (
            <line x1={q1} y1={OY - 7} x2={q2} y2={OY - 7} strokeWidth={5} strokeLinecap="round" style={{ stroke: C.gold }} opacity={0.85} />
          ) : null}
        </>
      )}
    </svg>
  );
}

/**
 * Elasticity side by side: the same price rise on curves of different
 * steepness, with the change in quantity picked out in gold on the axis.
 * kinds: any of perfectly-inelastic, inelastic, unitary, elastic,
 * perfectly-elastic (space separated). curve="supply" for PES.
 */
export function Elasticity({ kinds = "inelastic elastic", curve = "demand" }: { kinds?: string; curve?: "demand" | "supply" }) {
  const list = kinds.split(/\s+/).filter((k): k is Kind => k in ELASTIC_NOTE);
  const measure = curve === "demand" ? "PED" : "PES";
  return (
    <div className={`mt-8 grid grid-cols-1 gap-x-6 gap-y-8 ${list.length > 1 ? "sm:grid-cols-2" : ""}`}>
      {list.map((k) => (
        <div key={k}>
          <ElasticPanel kind={k} curve={curve} />
          <p className="mt-1 font-semibold text-foreground">{(k.charAt(0).toUpperCase() + k.slice(1)).replace("-", " ")} {curve}</p>
          <p className="mt-0.5 text-[16px] text-body">{measure} {ELASTIC_NOTE[k]}{k === "inelastic" || k === "elastic" ? (curve === "demand" ? " (ignore the minus sign)" : "") : ""}</p>
        </div>
      ))}
    </div>
  );
}
