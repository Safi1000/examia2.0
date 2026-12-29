/**
 * Checks /key-terms/mixed-up (lib/mixed-up.json): every report line and topic
 * page a pair points at exists and the line is about that pair, the wording
 * matches lib/key-terms.json where the term is there, and the words keep to the
 * house rules.
 * Run: node scripts/check-mixed-up.mjs          (add --list to print every line behind every pair)
 */
import { createJiti } from "jiti";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const { MIXED_UP, resolveRef } = await jiti.import(`${root}/lib/mixed-up.ts`);
const RAW = JSON.parse(readFileSync(`${root}/lib/mixed-up.json`, "utf8"));
const TERMS = JSON.parse(readFileSync(`${root}/lib/key-terms.json`, "utf8"));

let fail = 0;
const bad = (id, why) => {
  fail++;
  console.log(`FAIL ${id}: ${why}`);
};
const words = (s) => s.trim().split(/\s+/).length;
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
const cards = TERMS.flatMap((t) => t.levels.flatMap((l) => l.cards)).map((c) => ({ q: plain(c.q), a: plain(c.a) }));

/** A line has to name one of the pair's own words, or one of these where the summary puts it another way. */
const SAID = {
  "trade-discount-and-cash-discount": /discount/i,
  "cash-and-profit": /profit/i,
  "production-and-productivity": /output per worker/i,
  "autocratic-and-democratic-leadership": /leadership/i,
  "budget-deficit-and-current-account-deficit": /budget/i,
  "movement-along-and-shift-of-a-demand-curve": /demand/i,
};
const about = (p) => p.terms.flatMap((t) => t.name.toLowerCase().split(" ")).filter((w) => w.length > 4 && !["price", "account", "expenditure", "company", "description", "research", "limited", "trade", "terms"].includes(w));

const ids = new Set();
for (const p of RAW) {
  if (ids.has(p.id)) bad(p.id, "id used twice");
  ids.add(p.id);
  if (!["Accounting", "Business", "Economics"].includes(p.subject)) bad(p.id, `subject ${p.subject}`);
  if (!MIXED_UP.some((x) => x.id === p.id)) bad(p.id, "not shown: a report line or topic page does not exist");
  if (new Set(p.refs).size !== p.refs.length) bad(p.id, "same reference twice");
  for (const r of p.refs) {
    const line = resolveRef(r);
    if (!line) bad(p.id, `no report line ${r}`);
    else {
      const said = `${line.topic} ${line.text}`.toLowerCase().replace(/-/g, " ");
      const named = p.id === "terms-of-trade-and-balance-of-trade" ? /terms of trade/.test(said) : about(p).some((w) => said.includes(w.slice(0, 5)));
      if (!named && !SAID[p.id]?.test(said)) bad(p.id, `${r} is about something else: ${line.text}`);
    }
  }
  if (p.terms.length !== 2) bad(p.id, "needs two terms");
  for (const t of p.terms) {
    if (words(t.means) > 18) bad(p.id, `${t.name} is ${words(t.means)} words`);
    // Only cards that define the word itself, or set these two words against each other.
    const name = plain(t.name);
    const both = p.terms.map((x) => plain(x.name));
    const defs = cards.filter((c) => new RegExp(`^(what is|define|what are) (an? |the )?${name}( and |$)`).test(c.q) || (c.q.includes("difference between") && both.every((n) => c.q.includes(n))));
    const first = plain(t.means.split(". ")[0]);
    if (defs.length && !defs.some((c) => c.a.includes(first))) bad(p.id, `${t.name} does not match lib/key-terms.json: ${t.means}`);
  }
  const { q, choices, answer, reason } = p.check;
  if (choices.length !== 2 || choices[0] === choices[1] || ![0, 1].includes(answer)) bad(p.id, "needs two choices and one answer");
  if (p.term && !TERMS.some((t) => t.slug === p.term)) bad(p.id, `no key term ${p.term}`);
  const all = [p.title, ...p.terms.flatMap((t) => [t.name, t.means]), p.tell, q, ...choices, reason].join(" ");
  if (/[\u2013\u2014\u00b7\u2192!]|\w-\w|tuition/i.test(all)) bad(p.id, `house rules: ${all.match(/.{0,12}([\u2013\u2014\u00b7\u2192!]|\w-\w|tuition).{0,12}/i)[0]}`);
}

if (process.argv.includes("--list"))
  for (const p of MIXED_UP) {
    console.log(`\n${p.count}  ${p.title} (${p.subject})`);
    for (const r of RAW.find((x) => x.id === p.id).refs) console.log(`     ${r}  ${`${resolveRef(r)?.topic ? `[${resolveRef(r).topic}] ` : ""}${resolveRef(r)?.text}`}`);
  }
console.log(fail ? `${fail} problems` : `All good: ${MIXED_UP.length} pairs, ${RAW.reduce((n, p) => n + p.refs.length, 0)} report lines`);
process.exit(fail ? 1 : 0);
