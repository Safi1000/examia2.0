/**
 * Checks where every question and its answer start (lib/paper-guide.ts): prints the answer
 * pages that were left out because they are not certain, and fails on any page that the
 * file does not have or that goes backwards.
 * Run from site/:  JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-paper-guide.ts < /dev/null
 */
import { existsSync } from "node:fs";
import meta from "@/lib/past-paper-meta.json";
import { PAST_PAPER_SYLLABI, fileName, nextPapers, pageCount, papersFor } from "@/lib/past-papers";
import { paperGuide } from "@/lib/paper-guide";

const RAW = (meta as unknown as { m: Record<string, number> }).m;
const fails: string[] = [];
const dropped: string[] = [];
let papers = 0;
let questions = 0;
let jumps = 0;
let noFirst = 0;
let noNext = 0;
let withMarks = 0;
let withWhy = 0;
let runs = 0;

for (const s of PAST_PAPER_SYLLABI)
  for (const p of papersFor(s.code)) {
    const g = paperGuide(s, p);
    const qpPages = pageCount(fileName(p.code, p.session, "qp", p.pv));
    const msPages = pageCount(fileName(p.code, p.session, "ms", p.pv));
    if (g.length) papers++;
    if (!p.mcq && g.length && g.every((q) => q.marks)) {
      withMarks++;
      const sum = g.reduce((a, q) => a + q.marks!, 0);
      if (sum !== p.marks) fails.push(`${p.key}: question marks add up to ${sum}, the paper is out of ${p.marks}`);
    }
    if (p.mcq && g.length && g.every((q) => q.seg)) runs++;
    for (const q of g) {
      if (!q.topic?.why) continue;
      withWhy++;
      if (!existsSync(`public${q.topic.why}`)) fails.push(`${p.key}#${q.n}: no file ${q.topic.why}`);
    }
    let before = 0;
    let start = 0;
    for (const q of g) {
      questions++;
      if (q.qp) {
        const at = q.qp[0] + q.qp[1];
        if (q.qp[0] > qpPages) fails.push(`${p.key}#${q.n}: question on page ${q.qp[0]} of ${qpPages}`);
        if (at < start) fails.push(`${p.key}#${q.n}: starts before the question ahead of it`);
        start = at;
      }
      if (q.ms != null) {
        jumps++;
        if (q.ms > msPages) fails.push(`${p.key}#${q.n}: answer on page ${q.ms} of ${msPages}`);
        if (q.ms < before) fails.push(`${p.key}#${q.n}: answer page goes backwards`);
        before = q.ms;
      } else if (!p.mcq && RAW[`${p.key}#${q.n}`]) dropped.push(`${p.key}#${q.n} (page ${RAW[`${p.key}#${q.n}`]})`);
    }
    if (!p.mcq && g.length && g[0].ms == null) noFirst++;
    const next = nextPapers(p, 12);
    if (!next.length) noNext++;
    if (new Set(next.map((x) => x.key)).size !== next.length || next.some((x) => x.key === p.key)) fails.push(`${p.key}: next papers repeat`);
  }

console.log(`${papers} papers, ${questions} questions, ${jumps} answer pages.`);
console.log(`${dropped.length} answer pages left out: ${dropped.join(", ")}`);
console.log(`${noFirst} written papers open the mark scheme at page 1 (first answer page not certain).`);
console.log(`${withMarks} written papers know the marks of every question. ${runs} multiple choice papers can be answered one question at a time; ${withWhy} questions sit in a topic with written reasons.`);
console.log(`${noNext} papers have no next paper.`);
if (fails.length) {
  console.error(`FAILED, ${fails.length}:\n${fails.join("\n")}`);
  process.exit(1);
}
console.log("All good.");
