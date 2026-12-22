/**
 * Makes lib/topic-words.json for lib/topic-match.ts from the past papers on
 * this Mac (words), lib/past-paper-tags.json (topics) and the syllabuses.
 *   node --experimental-strip-types scripts/build-topic-words.mjs [--test]
 * --test keeps 2025 and later back and reports how often the match is right.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getDocumentProxy } from "unpdf";
import { linesFrom, readPaperParts } from "../lib/paper-parts.ts";
import { matchTopic, terms } from "../lib/topic-match.ts";

const J = (f) => JSON.parse(readFileSync(new URL(`../lib/${f}`, import.meta.url), "utf8"));
const TAGS = J("past-paper-tags.json");
const FAMILY = { "0452": "0452", 7707: "0452", "0455": "0455", 2281: "0455", "0450": "0264", 7115: "0264", 9706: "9706", 9708: "9708", 9609: "9609" };
const KEEP = 90;

const files = readdirSync("../past-papers", { recursive: true }).filter((f) => /_qp_.*\.pdf$/.test(f)).map((f) => join("../past-papers", f));
const rows = [];
let at = 0;
await Promise.all([1, 2, 3, 4].map(async () => {
  while (at < files.length) {
    const f = files[at++], paper = f.split("/").pop().replace("_qp_", "_").replace(".pdf", "");
    const pdf = await getDocumentProxy(new Uint8Array(readFileSync(f)), { verbosity: 0 });
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n), h = p.getViewport({ scale: 1 }).height;
      pages.push(linesFrom((await p.getTextContent()).items.filter((i) => i.str).map((i) => ({ str: i.str, x: i.transform[4], y: h - i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || 10 }))));
    }
    const byQ = {};
    for (const [id, w] of Object.entries(readPaperParts(pages).words)) (byQ[id.match(/^\d+/)[0]] ??= []).push(w);
    for (const [n, w] of Object.entries(byQ)) {
      const t = TAGS[`${paper}#${n}`], fam = FAMILY[paper.slice(0, 4)];
      if (t?.[0]) rows.push({ fam, year: Number(paper.slice(6, 8)), tags: t, words: w.join(" ") });
    }
  }
}));

function build(from) {
  const out = {};
  for (const fam of new Set(Object.values(FAMILY))) {
    const syl = J(`syllabus-data/${fam}.json`), topics = Array.isArray(syl) ? syl : syl.topics;
    const docs = from.filter((r) => r.fam === fam).map((r) => ({ t: r.tags[0], w: terms(r.words), k: 1 }));
    for (const t of topics) for (const s of t.subs) docs.push({ t: s.num, w: terms([s.name, s.name, t.name, ...s.parts.flatMap((p) => [p.name, ...p.points])].join(" . ")), k: 3 });
    const nums = [...new Set(docs.map((d) => d.t))], df = new Map();
    // How many topics use a word, not how many questions: a word every topic uses says nothing.
    const per = new Map(nums.map((n) => [n, { n: 0, c: new Map() }]));
    for (const d of docs) {
      const p = per.get(d.t);
      p.n += d.k;
      for (const w of new Set(d.w)) p.c.set(w, (p.c.get(w) ?? 0) + d.k);
    }
    for (const p of per.values()) for (const [w, c] of p.c) df.set(w, (df.get(w) ?? 0) + c / p.n);
    out[fam] = Object.fromEntries(nums.map((n) => {
      const p = per.get(n);
      const v = [...p.c].filter(([, c]) => c > 1).map(([w, c]) => [w, (c / p.n) * Math.log(1 + c) * ((c / p.n) / df.get(w))]).sort((a, b) => b[1] - a[1]).slice(0, KEEP);
      const len = Math.sqrt(v.reduce((a, [, x]) => a + x * x, 0)) || 1;
      return [n, Object.fromEntries(v.map(([w, x]) => [w, Math.round((x / len) * 1000) / 1000]))];
    }));
  }
  return out;
}

if (process.argv.includes("--test")) {
  const m = build(rows.filter((r) => r.year < 25));
  for (const fam of Object.keys(m)) {
    const te = rows.filter((r) => r.fam === fam && r.year >= 25);
    let right = 0, sure = 0, sureRight = 0, sureMain = 0;
    for (const r of te) {
      const g = matchTopic(m[fam], r.words), ok = r.tags.includes(g?.num);
      right += ok;
      if (g?.sure) { sure++; sureRight += ok; sureMain += r.tags.some((t) => t.split(".")[0] === g.num.split(".")[0]); }
    }
    const pc = (a, b) => `${Math.round((100 * a) / (b || 1))}%`;
    console.log(fam, te.length, "questions; right", pc(right, te.length), "| sure on", pc(sure, te.length), "right", pc(sureRight, sure), "same chapter", pc(sureMain, sure));
  }
} else {
  const m = build(rows);
  writeFileSync(new URL("../lib/topic-words.json", import.meta.url), JSON.stringify(m));
  console.log(rows.length, "questions read;", Math.round(JSON.stringify(m).length / 1024), "KB");
}
