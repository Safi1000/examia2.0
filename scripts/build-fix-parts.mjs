/**
 * Makes lib/fix-parts.json: single written parts from IGCSE and O Level
 * Business (0450) and AS Business (9609) Paper 1, each on one syllabus topic,
 * for the fix loop (lib/fix-server.ts). These subjects have no multiple choice
 * paper, and a whole question covers several topics.
 *   node --experimental-strip-types scripts/build-fix-parts.mjs
 * A part is kept only when its own words and the question's tags agree on the
 * topic, and when it can be answered from the words alone (no table, figure
 * or insert). Needs ../past-papers on this Mac.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getDocumentProxy } from "unpdf";
import { linesFrom, readPaperParts } from "../lib/paper-parts.ts";
import { matchTopic } from "../lib/topic-match.ts";

const J = (f) => JSON.parse(readFileSync(new URL(`../lib/${f}`, import.meta.url), "utf8"));
const TAGS = J("past-paper-tags.json"), WORDS = J("topic-words.json");
const FAMILY = { "0450": "0264", 9609: "9609" };
const LEAST = 3;

/** The words of the question, without the answer lines' labels, page numbers and margin codes. */
function tidy(s) {
  return s
    .replace(/[^\x20-\x7e‘’“”–£€…]+.*$/u, "")
    .replace(/\s(?:Aim|Way|Reason|Benefit|Advantage|Disadvantage|Limitation|Method|Objective|Characteristic|Expense|Factor|Example|Explanation|Working|Final answer|Answer|Opportunity|Problem|Feature|Role|Stage|Type|Source|Impact|Effect|Function|Drawback|Consideration|Justification|Conclusion|Recommendation|[A-Z][a-z]+(?: [a-z]+){0,3})(?: \d)?:.*$/, "")
    .replace(/\s+(?:EITHER|OR|Either|Or|Section B.*)$/, "")
    .replace(/\s+\d{1,2}\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}
const LEANS = /\b(table|fig(ure)?|appendix|extract|insert|following|chart|graph|diagram|calculate|below|above|your answer to|part \()\b/i;

const files = readdirSync("../past-papers", { recursive: true }).filter((f) => /(0450|9609)_[msw]\d\d_qp_1\d?\.pdf$/.test(f)).map((f) => join("../past-papers", f)).sort();
const out = {};
let read = 0;
for (const f of files) {
  const paper = f.split("/").pop().replace("_qp_", "_").replace(".pdf", ""), code = paper.slice(0, 4);
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(f)), { verbosity: 0 });
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n), h = p.getViewport({ scale: 1 }).height;
    pages.push(linesFrom((await p.getTextContent()).items.filter((i) => i.str).map((i) => ({ str: i.str, x: i.transform[4], y: h - i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || 10 }))));
  }
  const r = readPaperParts(pages);
  if (r.problems.length) continue;
  for (const p of r.parts) {
    const tags = TAGS[`${paper}#${p.q}`];
    if (!tags?.length || p.marks < LEAST || p.marks > 6) continue;
    read++;
    const t = tidy(r.words[p.id] ?? ""), c = code === "0450" ? tidy(r.words[String(p.q)] ?? "") : "";
    if (t.length < 25 || !/[.?]$/.test(t) || LEANS.test(t)) continue;
    // The business's story is needed when there is one, and it has to read on its own.
    if (code === "0450" && (c.length < 60 || LEANS.test(c) || !/[.?!’]$/.test(c))) continue;
    // A question filed under one topic only needs no second opinion.
    const m = tags.length === 1 ? { num: tags[0] } : matchTopic(WORDS[FAMILY[code]], t);
    if (!m || !tags.includes(m.num)) continue;
    ((out[code] ??= {})[m.num] ??= []).push({ id: `${paper}#${p.q}`, p: p.label, m: p.marks, t, ...(c ? { c } : {}) });
  }
}
writeFileSync(new URL("../lib/fix-parts.json", import.meta.url), JSON.stringify(out));
for (const [code, subs] of Object.entries(out)) console.log(code, Object.entries(subs).sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true })).map(([n, l]) => `${n}:${l.length}`).join(" "));
console.log(read, "parts read,", Object.values(out).flatMap((s) => Object.values(s).flat()).length, "kept,", Math.round(JSON.stringify(out).length / 1024), "KB");
