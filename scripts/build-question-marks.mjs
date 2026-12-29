/**
 * Builds lib/question-marks.json: how many marks each question on a written
 * paper carries, in the order of the questions.
 *
 *   node scripts/build-question-marks.mjs           writes the file
 *   node scripts/build-question-marks.mjs --check   only checks the file is up to date
 *
 * Adds up the [4] style marks printed on each question's own pages. A paper is
 * kept only when every question has marks and they add up to the total on its
 * front cover; anything else (a choice of questions, two questions on a page,
 * no text) is left out, never guessed. Where a worked solution exists, its
 * marks must be the same or this stops with an error.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LIB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../lib");
const json = (f) => JSON.parse(fs.readFileSync(path.join(LIB, f), "utf8"));
const meta = json("past-paper-meta.json");
const text = json("past-paper-text.json");
const solutions = json("worked-solutions.json");
const add = (xs) => xs.reduce((a, b) => a + b, 0);

const out = {};
const bad = [];
let left = 0;
let compared = 0;
for (const [key, questions] of Object.entries(meta.w).sort(([a], [b]) => a.localeCompare(b))) {
  const [code, series, pv] = key.split("_");
  const total = meta.p[key]?.[2];
  const pages = new Map((text[`${code}_${series}_qp_${pv}`] ?? []).map(([n, t]) => [Number(n), t]));
  const marks = questions.map(([, segs]) => add(segs.flatMap(([page]) => [...(pages.get(page) ?? "").matchAll(/\[\s*(\d{1,2})\s*\]/g)].map((m) => Number(m[1])))));
  if (!total || !marks.every(Boolean) || add(marks) !== total) {
    left++;
    continue;
  }
  out[key] = marks;
  const solved = solutions[key]?.questions.map((q) => add(q.parts.map((p) => p.marks)));
  if (solved) {
    compared++;
    if (solved.join() !== marks.join()) bad.push(`${key}: counted ${marks}, the worked solution says ${solved}`);
  }
}

console.log(`${Object.keys(out).length} papers with marks for every question, ${left} left out, ${compared} compared with a worked solution.`);
if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
const file = path.join(LIB, "question-marks.json");
const body = `{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`;
if (process.argv.includes("--check")) {
  if (fs.readFileSync(file, "utf8") !== body) {
    console.error("lib/question-marks.json is out of date: run node scripts/build-question-marks.mjs");
    process.exit(1);
  }
  console.log("Up to date.");
} else fs.writeFileSync(file, body);
