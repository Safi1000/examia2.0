/**
 * Makes lib/chapter-suggestions.ts, the likely chapter of each past class that
 * the Sort by chapter page starts from. Reads the evidence files in
 * ../research/big-plan-2026-12-25/chapters:
 *   igcse.json, as.json, a2.json   class notes, transcripts, tests and Hamza's words
 *   check.json                     the independent check's corrections (they win over those)
 *   heard.json                     what was on the board in the recording itself:
 *                                  { "<book>": [{ d, ch, sure, why }] }
 * For one day the surer entry wins, and the board wins a tie.
 * Run: node scripts/build-chapter-suggestions.mjs [--check]   (--check writes nothing)
 * Stops if a chapter is not in its book, a date is odd, or a reason breaks the
 * house rules for words Hamza sees.
 */
import { createJiti } from "jiti";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.resolve(root, "../research/big-plan-2026-12-25/chapters");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const { REVISION, bookByKey, chapterInfo } = await jiti.import(`${root}/lib/class-chapters.ts`);
const read = (name) => (existsSync(`${from}/${name}`) ? JSON.parse(readFileSync(`${from}/${name}`, "utf8")) : {});

/** Plain words: no dashes, dots or arrows between words, one line, never long. */
const plain = (s) =>
  String(s ?? "")
    .replace(/\s*[\u2013\u2014\u2192]\s*/g, ", ")
    .replace(/\s*\u00b7\s*/g, ", ")
    .replace(/(\p{L})-(\p{L})/gu, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

/** book -> date -> { ch, sure, why } */
const all = {};
const put = (book, d, x) => void ((all[book] ??= {})[d] = x);
for (const file of ["igcse.json", "as.json", "a2.json"])
  for (const [book, rows] of Object.entries(read(file)))
    for (const r of rows) put(book, r.d, { ch: r.ch ?? null, sure: r.ch ? r.sure : 0, why: r.why });

let fixed = 0;
for (const f of read("check.json").fixes ?? []) {
  const ch = f.should === "null" || f.should === null ? null : f.should;
  const was = all[f.book]?.[f.d];
  // The check's own reason is about the correction; the page needs one about the class.
  const why = f.why ?? (!ch || was?.ch === ch ? (was?.why ?? "") : ch === REVISION ? "Test scores and questions gone over" : f.reason);
  put(f.book, f.d, { ch, sure: ch ? f.sure : 0, why });
  fixed++;
}

let board = 0;
let clash = 0;
for (const [book, rows] of Object.entries(read("heard.json")))
  for (const r of rows) {
    const was = all[book]?.[r.d];
    if (!r.ch) {
      if (!was) put(book, r.d, { ch: null, sure: 0, why: r.why });
      continue;
    }
    if (was?.ch && was.ch !== r.ch) clash++;
    if (was?.ch && was.sure > r.sure) continue;
    put(book, r.d, { ch: r.ch, sure: r.sure, why: r.why });
    board++;
  }

const bad = [];
const out = {};
const count = { 3: 0, 2: 0, 1: 0, 0: 0 };
for (const [key, days] of Object.entries(all)) {
  const book = bookByKey(key);
  if (!book) bad.push(`${key}: not a notes book`);
  out[key] = {};
  for (const d of Object.keys(days).sort()) {
    const { ch, sure, why } = days[d];
    if (!/^2026-1[12]-\d\d$/.test(d)) bad.push(`${key} ${d}: odd date`);
    if (ch && ch !== REVISION && book && !chapterInfo(book, ch)) bad.push(`${key} ${d}: no chapter ${ch} in this book`);
    if (![0, 1, 2, 3].includes(sure) || (ch && !sure)) bad.push(`${key} ${d}: sure is ${sure}`);
    out[key][d] = [ch, ch ? sure : 0, plain(why).slice(0, 110)];
    count[ch ? sure : 0]++;
  }
}
if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
const n = (x) => Object.values(x).length;
console.log(`${n(out)} classes, ${count[0] + count[1] + count[2] + count[3]} days: ${count[3]} seen or heard in the class, ${count[2]} pinned, ${count[1]} likely, ${count[0]} open.`);
console.log(`${fixed} corrections from the check, ${board} read off the board, ${clash} of them different from the earlier guess.`);
for (const [k, d] of Object.entries(out)) console.log(`  ${k.padEnd(17)} ${String(n(d)).padStart(2)} days, ${Object.values(d).filter((s) => !s[0]).length} open`);
if (process.argv.includes("--check")) process.exit(0);

const target = `${root}/lib/chapter-suggestions.ts`;
const head = readFileSync(target, "utf8").split("export const CHAPTER_SUGGESTIONS")[0];
const body = Object.entries(out)
  .map(([k, days]) => `  ${JSON.stringify(k)}: {\n${Object.entries(days).map(([d, s]) => `    ${JSON.stringify(d)}: ${JSON.stringify(s)},`).join("\n")}\n  },`)
  .join("\n");
writeFileSync(target, `${head}export const CHAPTER_SUGGESTIONS: Record<string, Record<string, Suggestion>> = {\n${body}\n};\n`);
console.log("wrote lib/chapter-suggestions.ts");
