/**
 * What a mark on one paper is worth on a normal paper of the same kind.
 *
 * Cambridge sets lower grade marks when a paper is harder. A paper's scale joins
 * its own grade marks to the usual ones (the middle since 2022) with straight
 * lines, and a mark is read off it. Pure arithmetic with no data in it, so the
 * browser can use it: the server makes the scale (lib/fair-scale.ts) and sends
 * it along.
 *
 *   const scale = fairScale(p);             // server, null when it can't be said
 *   scale && fairMark(scale.points, 50)     // anywhere: 57
 *
 * Checked by scripts/check-fair-mark.ts.
 */

/** [mark on this paper, the same standard on a normal paper], lowest first, from [0, 0] to full marks. */
export type FairPoint = [raw: number, usual: number];

export interface FairScale {
  max: number;
  points: FairPoint[];
  /** Judged on the A mark: 4 points in 100 or more away from the usual one. */
  feel: "harder" | "normal" | "easier";
  /** The A mark on this paper, and the usual one as a whole mark. */
  a: number;
  usualA: number;
}

export const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

/** The points to join. Where two grades share a mark the higher grade counts, so nothing divides by zero. */
export function fairPoints(max: number, grades: Array<[string, number]>, usual: Record<string, number>): FairPoint[] {
  const out: FairPoint[] = [[max, max]];
  // Grades run highest first.
  for (const [g, raw] of grades) {
    const to = usual[g];
    const [lastRaw, lastTo] = out[out.length - 1];
    if (to != null && raw > 0 && raw < lastRaw && to <= lastTo) out.push([raw, to]);
  }
  out.push([0, 0]);
  return out.reverse();
}

/** A whole mark on a normal paper, never below zero or above full marks. */
export function fairMark(points: FairPoint[], score: number): number {
  const top = points[points.length - 1];
  if (score <= 0) return 0;
  if (score >= top[0]) return top[1];
  const i = points.findIndex(([raw]) => raw >= score);
  const [r0, u0] = points[i - 1];
  const [r1, u1] = points[i];
  return Math.round(u0 + ((score - r0) / (r1 - r0)) * (u1 - u0));
}
