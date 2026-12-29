/**
 * Checks "what your mark is worth" (lib/fair-mark.ts, lib/fair-scale.ts) over
 * every paper on the site: three marks worked out by hand, a grade mark always
 * lands on the usual mark for that grade, and a higher mark is never worth less.
 *
 *   npx tsx scripts/check-fair-mark.ts
 */
import { fairMark, median } from "@/lib/fair-mark";
import { fairScale } from "@/lib/fair-scale";
import { PAST_PAPER_SYLLABI, papersFor, thresholdsFor, type Paper } from "@/lib/past-papers";

const bad: string[] = [];
const all = PAST_PAPER_SYLLABI.flatMap((s) => papersFor(s.code));

for (const [key, mark, worth] of [["0452_s22_21", 50, 57], ["0452_m24_22", 60, 49], ["9706_w24_31", 40, 44]] as const) {
  const scale = fairScale(all.find((p) => p.key === key)!);
  const got = scale && fairMark(scale.points, mark);
  if (got !== worth) bad.push(`${key}: ${mark} should be worth ${worth}, got ${got}`);
}

const usual = (p: Paper, max: number, g: string) =>
  median(
    all
      .filter((o) => o.code === p.code && o.num === p.num && o.session.y >= 2022 && "123".includes(o.pv.slice(-1)))
      .map((o) => thresholdsFor(o))
      .filter((t) => t?.max === max)
      .flatMap((t) => t!.grades.filter(([x]) => x === g).map(([, n]) => n)),
  );

const count = { harder: 0, normal: 0, easier: 0, none: 0 };
for (const p of all) {
  const scale = fairScale(p);
  if (!scale) {
    count.none++;
    continue;
  }
  count[scale.feel]++;
  if (p.session.y < 2022) bad.push(`${p.key}: 2020 and 2021 papers get no scale`);
  const t = thresholdsFor(p)!;
  t.grades.forEach(([g, raw], i) => {
    // Two grades on one mark: only the higher one is a point.
    if (raw <= 0 || t.grades[i - 1]?.[1] === raw) return;
    const want = Math.round(usual(p, t.max, g));
    if (fairMark(scale.points, raw) !== want) bad.push(`${p.key}: grade ${g} at ${raw} should be worth ${want}, got ${fairMark(scale.points, raw)}`);
  });
  for (let n = 1; n <= t.max; n++) if (!(fairMark(scale.points, n) >= fairMark(scale.points, n - 1))) bad.push(`${p.key}: ${n} is worth less than ${n - 1}`);
  if (fairMark(scale.points, 0) !== 0 || fairMark(scale.points, t.max) !== t.max) bad.push(`${p.key}: the ends don't hold`);
}

console.log(`${all.length} papers: ${count.harder} harder, ${count.normal} about normal, ${count.easier} easier, ${count.none} with nothing to say.`);
if (bad.length) {
  console.error(`${bad.length} problems:\n${bad.slice(0, 40).join("\n")}`);
  process.exit(1);
}
console.log("All good.");
