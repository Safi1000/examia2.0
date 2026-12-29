/**
 * Topic practice files for /tools/past-paper-mcq: one small file per topic, in
 * Accounting and Economics, with where each past paper question is, its official
 * answer letter and the written reason, so a student only ever loads the topic
 * being practised.
 *
 *   node scripts/build-mcq-reasons.mjs            checks everything, then writes public/mcq-reasons
 *   node scripts/build-mcq-reasons.mjs --check    writes nothing: also proves the files are up to date and tests the practice rules
 *
 * Reads only files on this computer: no network, no database.
 * - Reasons for 0452 and 7707: ../mobile-1.2/src/data/questions/explain.json (made by ../tools/explain/build.py).
 * - Reasons for 0455, 2281 and 9706: ../tools/explain/economics and ../tools/explain/as-accounting,
 *   where fix-*.jsonl (the second reader's corrections) wins over out-*.jsonl.
 *   A question repeated in another paper shares one reason and is asked once.
 * - Questions, topics, pages and official letters: lib/topical.ts, the same data the past paper pages use.
 *
 * It stops, writing nothing, when a reason has no question, when the letter it
 * explains is not the official key, when two "repeats" are not the same
 * question, or when a line breaks the house wording rules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(SITE, "public/mcq-reasons");
const SOURCE = path.resolve(SITE, "../mobile-1.2/src/data/questions/explain.json");
const MORE = ["economics", "as-accounting"].map((d) => path.resolve(SITE, "../tools/explain", d));
const CHECK = process.argv.includes("--check");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${SITE}/` } });
const { topicalFor } = await jiti.import(`${SITE}/lib/topical.ts`);
const { syllabusByPaperCode } = await jiti.import(`${SITE}/lib/past-papers.ts`);
const P = await jiti.import(`${SITE}/lib/mcq-practice.ts`);
const R = await jiti.import(`${SITE}/lib/mcq-reasons.ts`);
const json = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

const CODES = ["0452", "7707", "9706", "0455", "2281"];
/** AS Paper 1 is the only multiple choice paper of 9706, so its practice stops at the AS topics (1 and 2). */
const inPractice = (code, num) => code !== "9706" || Number(num.split(".")[0]) <= 2;
/** A topic opens with reasons only when it has this many explained questions; below it, every question on the topic is asked. */
const ENOUGH = 5;
/** Topic names short enough for a phone. Anything not listed keeps the syllabus's own name. */
const ACCOUNTING = {
  2.1: "Double entry",
  3.2: "Correction of errors",
  4.1: "Capital and revenue items",
  4.2: "Depreciation and disposal",
  4.3: "Other payables and receivables",
  4.4: "Irrecoverable debts",
  4.5: "Valuing inventory",
  6.1: "Calculating ratios",
  6.2: "Interpreting ratios",
  6.3: "Comparing businesses",
};
const ECONOMICS = {
  1.1: "The basic economic problem",
  1.4: "Production possibility curves",
  2.1: "The role of markets",
  2.6: "Price elasticity of demand",
  2.7: "Price elasticity of supply",
  4.1: "Government aims",
  4.4: "Supply side policy",
  5.4: "Differences in development",
  6.4: "The current account",
};
const AS_ACCOUNTING = {
  1.3: "Non current assets",
  1.4: "Reconciliation and errors",
  1.5: "Financial statements",
  1.6: "Ratios and analysis",
  2.2: "Costing methods",
};
const SHORT = { "0452": ACCOUNTING, "7707": ACCOUNTING, "9706": AS_ACCOUNTING, "0455": ECONOMICS, "2281": ECONOMICS };

const problems = [];
const { x: reasons, same } = json(SOURCE);
for (const dir of MORE) {
  const names = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  const mine = {};
  for (const f of [...names.filter((n) => n.startsWith("out-")), ...names.filter((n) => n.startsWith("fix-"))])
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const { id, why, not, rule, drop } = JSON.parse(line);
      if (drop) delete mine[id];
      else mine[id] = [why, not, rule];
    }
  for (const [id, r] of Object.entries(mine)) reasons[id] ??= r;
  for (const [id, main] of Object.entries(json(path.join(dir, "same.json")))) if (reasons[main] && !reasons[id]) same[id] ??= main;
}
/**
 * Rules that also stand alone under "Know these first" on a topic page, reworded to the 2027 syllabus
 * (29 Dec 2026). The questions themselves are old and say "provision", so the new word comes with the old one.
 */
const RULE_WORDING = {
  "0455_s22_13#16": "Aims: growth, full employment, stable prices, balance of payments stability, income redistribution, environmental sustainability.",
  "0452_w22_12#34": "Business entity: the business is treated as separate from its owner.",
  "0452_s25_12#11": "Bank statement to cash book: less unpresented cheques, plus uncredited deposits.",
  "0452_s22_11#20": "Write off irrecoverable debts first, then work out the allowance (called a provision in older papers).",
  "0452_s24_12#25": "A fall in the allowance (or provision) is income, a rise is an expense.",
};
for (const [id, rule] of Object.entries(RULE_WORDING)) {
  if (reasons[id]) reasons[id] = [reasons[id][0], reasons[id][1], rule];
  else problems.push(`${id}: a reworded rule with no reason`);
}
const dups = json(path.join(SITE, "lib/past-paper-dups.json")).d;
const typed = json(path.join(SITE, "lib/past-paper-mcq.json")).q;

/** Every filed multiple choice question of the two syllabuses: id -> letter, topic, page. */
const site = new Map();
for (const code of CODES)
  for (const e of topicalFor(code))
    for (const q of e.questions)
      if (q.kind === "mcq") site.set(q.id, { letter: q.a, code, sub: e.sub.num, n: q.n, seg: q.segs[0], page: Number(/\/(\d+)\.jpg$/.exec(q.segs[0].img)?.[1]), paper: q.id.split("#")[0] });

// 1. Every reason sits on a real question and explains the official letter.
const BAD = [
  [/[-\u2010-\u2015\u2212\u00b7\u2022\u2190-\u21ff]/, "a dash, dot or arrow"],
  [/\b(we|us|our|ours|let's)\b/i, "we, us or our"],
  [/\b(option|answer is) [A-D]\b/, "names a letter"],
  // Not "fee" or "seat": in a question they are a cost or a cinema seat, never the price of a class or a place in it.
  [/\b(seats left|small group|class size|tuition)\b/i, "a word kept off public pages"],
];
const checkWords = (id, text) => {
  if (typeof text !== "string" || !text.trim()) return problems.push(`${id}: empty line`);
  for (const [re, why] of BAD) if (re.test(text)) problems.push(`${id}: ${why}: ${text}`);
};
const words = (id) => {
  const [paper, n] = id.split("#");
  const row = typed[paper]?.[n - 1];
  return row?.[7] ? JSON.stringify([row[7], row[8]]).replace(/\u00ad/g, "").replace(/\s+/g, " ") : null;
};
/** Any run of 9 words shared with the question itself is Cambridge's wording, not a reason. */
const RUN = 9;
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9$% ]+/g, " ").split(/\s+/).filter(Boolean);
const copied = (id, text) => {
  const q = ` ${plain(words(id) ?? "").join(" ")} `;
  const t = plain(text);
  for (let i = 0; i + RUN <= t.length; i++) if (q.includes(` ${t.slice(i, i + RUN).join(" ")} `)) return t.slice(i, i + RUN).join(" ");
  return null;
};
for (const [id, [why, not, rule]] of Object.entries(reasons)) {
  const q = site.get(id);
  if (!q) {
    problems.push(`${id}: no such question on the site`);
    continue;
  }
  const others = Object.keys(not).sort().join("");
  if (others !== "ABCD".replace(q.letter, "")) problems.push(`${id}: explains ${others || "nothing"} as wrong, official key is ${q.letter}`);
  for (const t of [why, rule, ...Object.values(not)]) {
    checkWords(id, t);
    const c = copied(id, t);
    if (c) problems.push(`${id}: copies the paper: "${c}"`);
  }
}
// 2. A repeat is the same question, with the same letter.
for (const [id, main] of Object.entries(same)) {
  const a = site.get(id);
  if (!a) problems.push(`${id}: a repeat with no question on the site`);
  else if (!reasons[main]) problems.push(`${id}: repeats ${main}, which has no reason`);
  else if (a.letter !== site.get(main)?.letter) problems.push(`${id}: key ${a.letter}, but ${main} is ${site.get(main)?.letter}`);
  else if (!dups[id] || dups[id] !== dups[main]) problems.push(`${id}: not filed as a repeat of ${main}`);
}

// 3. One file per topic. A question asked in several papers is asked once.
const files = {};
const index = {};
/** "$120 000" must never break over two lines on a phone. */
const keep = (s) => s.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");
const tidy = ([why, not, rule]) => [keep(why), Object.fromEntries(Object.entries(not).map(([l, t]) => [l, keep(t)])), keep(rule)];
const reasonFor = (id) => reasons[id] ?? reasons[same[id]] ?? null;
/** The same reason by group, so a question on a topic page finds it under any of its repeats. */
const groupReason = new Map([...Object.keys(reasons), ...Object.keys(same)].map((id) => [dups[id] ?? id, reasonFor(id)]));
/** A repeat may list its choices in another order. Then the letters do not fit, so it shows no reason. */
const fitsKey = (id) => {
  const r = groupReason.get(dups[id] ?? id);
  return !!r && !r[1][site.get(id).letter];
};
let onTopicPages = 0;
const newest = (k) => Number(k.slice(6, 8)) * 10 + { m: 1, s: 2, w: 3 }[k[5]];
for (const code of CODES) {
  const slug = syllabusByPaperCode(code).slug;
  index[code] = [];
  const asked = new Set();
  for (const e of topicalFor(code)) {
    if (!inPractice(code, e.sub.num)) continue;
    // Repeats together, each group with every paper it appears in.
    const groups = new Map();
    for (const q of e.questions) {
      if (q.kind !== "mcq") continue;
      const g = dups[q.id] ?? q.id;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(q.id);
    }
    for (const g of [...groups.keys()]) {
      // A repeat filed under two topics is asked under the first only.
      if (asked.has(g)) groups.delete(g);
      asked.add(g);
      const ids = groups.get(g) ?? [];
      if (new Set(ids.map((id) => site.get(id).letter)).size > 1) problems.push(`${g}: repeats with different keys: ${ids.join(", ")}`);
    }
    const explained = [...groups].filter(([, ids]) => ids.some(reasonFor));
    const full = explained.length >= ENOUGH;
    const left = new Map(full ? explained : groups);
    if (!left.size) continue;
    // As few papers to open as possible: take the paper that covers most of what is left, newest first on a tie.
    const papers = [];
    const rows = [];
    while (left.size) {
      const cover = new Map();
      for (const ids of left.values()) for (const p of new Set(ids.map((id) => site.get(id).paper))) cover.set(p, (cover.get(p) ?? 0) + 1);
      const [best] = [...cover].sort((a, b) => b[1] - a[1] || newest(b[0]) - newest(a[0]) || a[0].localeCompare(b[0]))[0];
      const here = [...left].flatMap(([g, ids]) => ids.filter((id) => site.get(id).paper === best).slice(0, 1).map((id) => ({ g, id, ids })));
      here.sort((a, b) => site.get(a.id).n - site.get(b.id).n);
      for (const { g, id, ids } of here) {
        const q = site.get(id);
        const r = reasonFor(id) ?? ids.map(reasonFor).find(Boolean);
        if (!Number.isInteger(q.page)) problems.push(`${id}: no page number`);
        rows.push([papers.length, q.n, q.page, q.letter, ...(r ? [tidy(r)] : [])]);
        left.delete(g);
      }
      papers.push(best);
    }
    const name = SHORT[code][e.sub.num] ?? e.sub.name;
    checkWords(`topic ${e.sub.num}`, name);
    const file = `${code}/${e.sub.num.replace(".", "-")}.json`;
    // The topic page lists every question, repeats too. `s`: another question's id and the row that explains it.
    // `x`: the reason itself, for a question that is asked under a different topic here (lib/mcq-reasons.ts).
    const idAt = rows.map((r) => `${papers[r[0]]}#${r[1]}`);
    const rowOf = new Map(idAt.map((id, i) => [dups[id] ?? id, i]));
    const s = {};
    const x = {};
    for (const q of e.questions) {
      if (q.kind !== "mcq") continue;
      const g = dups[q.id] ?? q.id;
      const i = rowOf.get(g);
      const reason = groupReason.get(g);
      if (!reason || !fitsKey(q.id)) continue;
      onTopicPages++;
      if (i === undefined) x[q.id] = tidy(reason);
      else if (idAt[i] !== q.id) s[q.id] = i;
    }
    // `c`: where each row's question sits on its page (top, bottom, and the page's shape when it is not A4).
    const c = idAt.map((id) => {
      const { t, b, r } = site.get(id).seg;
      return r === 1.414 ? [t, b] : [t, b, r];
    });
    files[file] = JSON.stringify({ p: papers, q: rows, c, ...(Object.keys(s).length ? { s } : {}), ...(Object.keys(x).length ? { x } : {}) });
    index[code].push({ topic: name, file: `/mcq-reasons/${file}`, count: rows.length, reasons: full, all: `/past-papers/${slug}/topics/${e.slug}` });
  }
  // Topics with a reason for every answer come first, each part in syllabus order.
  index[code].sort((a, b) => Number(b.reasons) - Number(a.reasons));
}
files["index.json"] = JSON.stringify(index);

if (problems.length) {
  console.log(`${problems.length} problems, nothing written\n${problems.slice(0, 40).join("\n")}`);
  process.exit(1);
}
const sizes = Object.values(files).map((s) => Buffer.byteLength(s));
for (const code of CODES) {
  const t = index[code];
  const sum = (l) => l.reduce((n, x) => n + x.count, 0);
  const why = t.filter((x) => x.reasons);
  console.log(`${code}: ${why.length} topics, ${sum(why)} questions, all with a reason; ${t.length - why.length} more topics, ${sum(t) - sum(why)} questions`);
}
console.log(`${Object.keys(reasons).length} reasons and ${Object.keys(same).length} repeats agree with the official keys; ${sizes.length} files, largest ${(Math.max(...sizes) / 1024).toFixed(1)} KB`);
console.log(`${onTopicPages} questions on the past paper topic pages show a reason`);

if (!CHECK) {
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true });
    fs.writeFileSync(path.join(OUT, f), text);
  }
  console.log("written to public/mcq-reasons");
  process.exit(0);
}

// --check: the files on disk, then the rules a student meets.
let pass = 0;
let fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return pass++;
  fail++;
  console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const onDisk = fs.existsSync(OUT) ? fs.readdirSync(OUT, { recursive: true }).map(String).filter((f) => f.endsWith(".json")).sort() : [];
eq("the same files are on disk", onDisk, Object.keys(files).sort());
eq("files out of date", onDisk.filter((f) => files[f] && fs.readFileSync(path.join(OUT, f), "utf8") !== files[f]), []);

for (const code of CODES)
  for (const t of index[code]) {
    const items = P.readTopicFile(JSON.parse(files[t.file.replace("/mcq-reasons/", "")]));
    eq(`${t.file} count`, items?.length, t.count);
    eq(`${t.file} no question twice`, new Set(items.map((q) => dups[q.id] ?? q.id)).size, items.length);
    eq(`${t.file} letters are the official key`, items.filter((q) => q.correct !== site.get(q.id)?.letter).length, 0);
    eq(`${t.file} the picture the topic page shows`, items.filter((q) => JSON.stringify(q.seg) !== JSON.stringify(site.get(q.id)?.seg)).map((q) => q.id), []);
    if (t.reasons) eq(`${t.file} a reason for every answer`, items.filter((q) => !q.reason).length, 0);
    eq(`${t.file} every other letter explained`, items.filter((q) => q.reason && ["A", "B", "C", "D"].some((l) => l !== q.correct && !q.reason.not[l])).length, 0);
    eq(`${t.file} sets`, P.splitSets(items).flat().length, items.length);
    // What the topic page shows: a reason only under a question it explains, and never one for the right letter.
    const shown = R.reasonsById(JSON.parse(files[t.file.replace("/mcq-reasons/", "")]));
    const wrong = [...shown].filter(([id, r]) => !site.get(id) || groupReason.get(dups[id] ?? id)?.[2].replace(/\u00a0/g, " ") !== r.rule.replace(/\u00a0/g, " ") || r.not[site.get(id).letter]);
    eq(`${t.file} the topic page's reasons`, wrong.map(([id]) => id), []);
  }
eq("a spoilt file shows no reasons", [null, "<html>", { p: [], q: [] }, { p: ["0452_m22_12"], q: [[0, 7, 3, "B"]], s: { a: 9 }, x: { b: 1 } }].map((f) => R.reasonsById(f).size), [0, 0, 0, 0]);

eq("big numbers stay on one line", Object.values(files).filter((s) => /\d \d{3}(?!\d)/.test(s)).length, 0);
eq("only big numbers are joined", [keep("$120 000 less $1800"), keep("1 200 000"), keep("8 of 10 in 2024")], ["$120\u00a0000 less $1800", "1\u00a0200\u00a0000", "8 of 10 in 2024"]);

const [item] = P.readTopicFile({ p: ["0452_m22_12"], q: [[0, 7, 3, "B"]] });
eq("paper, link and page", [item.paper, item.questionPaper.endsWith("/pdf/0452_m22_qp_12.pdf#page=3"), item.page, item.n], ["0452/12, February/March 2022", true, 3, 7]);
eq("no reason: none invented", item.reason, undefined);
eq("no page: opens the paper", P.readTopicFile({ p: ["0452_m22_12"], q: [[0, 7, null, "B"]] })[0].questionPaper.endsWith("_12.pdf"), true);
eq("no place on the page, or a wrong one: no picture", [undefined, [[0.5, 0.2]], [["a", 1]], [[0, 9]], [null]].map((c) => P.readTopicFile({ p: ["0452_m22_12"], q: [[0, 7, 3, "B"]], c })[0].seg ?? null), [null, null, null, null, null]);
for (const [name, bad] of [["nothing", null], ["empty", { p: [], q: [] }], ["a web page instead", "<html>"], ["bad paper", { p: ["x"], q: [[0, 1, 1, "A"]] }], ["bad letter", { p: ["0452_m22_12"], q: [[0, 1, 1, "E"]] }], ["bad number", { p: ["0452_m22_12"], q: [[0, 0, 1, "A"]] }], ["bad row", { p: ["0452_m22_12"], q: [null] }]])
  eq(`broken file: ${name}`, P.readTopicFile(bad), null);

eq("set lengths", [1, 5, 10, 11, 14, 21, 31].map((n) => P.splitSets(Array(n).fill(0)).map((s) => s.length)), [[1], [5], [10], [6, 5], [7, 7], [7, 7, 7], [8, 8, 8, 7]]);
eq("no questions, no sets", P.splitSets([]), []);

const why = (rule) => ({ why: "w", not: {}, rule });
const set = [
  { id: "1", paper: "", questionPaper: "", n: 1, correct: "A", reason: why("one") },
  { id: "2", paper: "", questionPaper: "", n: 2, correct: "B", reason: why("two") },
  { id: "3", paper: "", questionPaper: "", n: 3, correct: "C", reason: why("two") },
  { id: "4", paper: "", questionPaper: "", n: 4, correct: "D" },
];
let run = P.newRun();
eq("next before answering does nothing", P.next(run, set), run);
run = P.pick(run, set, "B");
eq("same wrong letter twice counts once", P.pick(run, set, "B"), run);
eq("still open after a wrong one", P.next(run, set).i, 0);
run = P.pick(run, set, "A");
eq("tries kept in order", run.tries, ["BA"]);
eq("tapping after it is solved does nothing", P.pick(run, set, "C"), run);
run = P.next(run, set);
eq("pressing next twice moves once", P.next(run, set).i, 1);
run = P.pick(run, set, P.SHOWN);
eq("showing the answer closes the question", [P.solved(set[1], run.tries[1]), P.firstRight(set[1], run.tries[1])], [true, false]);
run = P.next(run, set);
run = P.next(P.pick(P.pick(run, set, "D"), set, "C"), set);
run = P.next(P.pick(run, set, "D"), set);
eq("finished", [run.i, P.score(run, set)], [4, 1]);
eq("fix first: hardest first, each rule once", P.fixFirst(run, set).map((x) => x.text), ["two", "one"]);
eq("tapping after the end does nothing", P.pick(run, set, "A"), run);
eq("all right: nothing to fix", P.fixFirst({ set: 0, i: 1, tries: ["A"] }, set.slice(0, 1)), []);
eq("missed with no reason: the letter", P.fixFirst({ set: 0, i: 1, tries: ["AD"] }, set.slice(3)).map((x) => x.text), ["The answer to this one is D. Go back over it in the paper."]);
eq("never more than two", P.fixFirst({ set: 0, i: 4, tries: ["BA", "AB", "AC", "AD"] }, set).length, 2);

eq("saved place comes back", P.readSaved(JSON.stringify({ topic: "T", run })), { topic: "T", run });
eq("shown answer comes back", P.readSaved('{"topic":"T","run":{"set":0,"i":0,"tries":["?"]}}')?.run.tries, ["?"]);
for (const raw of [null, "", "{", "null", '{"topic":1}', '{"topic":"T","run":{"set":0,"i":-1,"tries":[]}}', '{"topic":"T","run":{"set":0,"i":0,"tries":["X"]}}', '{"topic":"T","run":{"set":0,"i":0,"tries":[null]}}'])
  eq(`spoilt saved place: ${raw}`, P.readSaved(raw), null);
eq("saved place fits", P.fits(run, set), true);
eq("saved place too long", P.fits(run, set.slice(0, 2)), false);
eq("saved place, that set is gone", P.fits(run, undefined), false);
eq("saved place, answers changed", P.fits({ set: 0, i: 1, tries: ["B"] }, set), false);

console.log(`${pass} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
