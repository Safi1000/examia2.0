// Finds wording that reads as machine written, in the articles and in the public pages.
// Rules: seo/article-standard.md, section 3.
//   node scripts/check-machine-words.mjs                 articles, app, components and lib, and sentences used again and again
//   node scripts/check-machine-words.mjs <slug> [...]    only these articles, word rules only
//   node scripts/check-machine-words.mjs --selftest      proves each rule still catches its fault
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(SITE, "content/blog");
// This article compares three subjects, so it links to all three classes by hand.
const LINKS_BY_HAND = "o-level-to-a-level-accounting-business-economics";
/** A sentence in more articles or pages than this is a template, not writing. */
const MOST = 5;

/** [what to find, why, one or more lines it must catch]. These hold everywhere. */
const RULES = [
  [/\b(get|gets|getting) stuck\b/i, "says where students get stuck: name the report or cut it", ["This is where students get stuck."]],
  [/\bIn my (teaching|experience)\b|\bstudents I teach\b|\b(many|most) of my (new )?(\w+ )?students\b/i, "claim from experience: only Hamza can add this", ["In my experience, this is hard.", "Most of the students I teach get this wrong.", "Many of my students forget it."]],
  [/\bgood news\b|matters more than it looks|the other half of the story|\bthe honest answer\b|\bis the lesson\b/i, "filler: cut it", ["There is good news in the reports too."]],
  [/\b(dive|diving|delve|delving) (deep |deeper |right |straight )?in(to)?\b|\blet us (look|take|explore|dive|begin|start)\b|\bin today's world\b|\bgame.?changer\b|\bunlock (your|the)\b|\bit is (important|worth) (to note|noting)\b/i, "stock phrase: say the thing itself", ["Let us dive into the topic.", "It is important to note that profit is not cash."]],
  [/\bmain or second (tag|topic)\b|\b(carry|carries|under) the \d+(\.\d+)? tag\b|\b(is|are|was|were|questions?|papers?|I have) tagged\b|\btagged (questions?|under|to)\b|\btags file\b|\bquestion tagger\b/i, "site jargon: say how many questions there are on the topic", ["100 whole questions carry the 1.6 tag, as main or second tag.", "Every tagged question is here."]],
];
/** Articles only: a page that sells a class may say how I teach, and a page about a test I ran (/past-papers/predicted-papers) has to say what I checked. */
const ARTICLE_RULES = [
  [/\b(how|the way|the order|the shape) I teach\b|\bmethod I teach\b|\bI tell my students\b/i, "talks about teaching: just give the steps", ["This is how I teach it."]],
  [/strength of wording|\breports? I (opened|read|used)\b|\b(schemes?|papers?|questions?|sets?|reports?) I (opened|read|found|checked|looked at)\b|\bI checked\b|\bI (opened|looked at) (every|all|the|\d)/i, "describes the checking: say what was counted", ["In the schemes I opened, it was 4 marks.", "In the mark schemes I checked, it was 4 marks.", "In every Paper 1 I checked, there were four."]],
  [/\]\(\/tuition\//, "class link by hand: the site adds it after the author line", ["See my [classes](/tuition/accounting/a-level)."]],
];
/** One teacher writes this site. Quoted words are someone else's. */
const WE = [/\b(we|our|ours|us|we're|we've|let's)\b/i, "we, our or us: this site is one person, say I or my", ["On our past paper pages, there are 100.", "Let's start with the ledger."]];

/** Sentences that may repeat, and why. In small letters, every number and code as #. */
const MAY_REPEAT = new Map([
  ["these are my own questions.", "tells a student that Cambridge did not set them"],
  ["all three are my own.", "the same, under three practice questions"],
  ["the figures are my own.", "the same, for an example"],
  ["prepared by hamza teaches.", "the byline"],
  ["papers, mark schemes and reports are © cambridge university press & assessment, shared here for students' revision.", "the copyright line, which has to match"],
]);
/** Lines that may keep a word a rule bans, by how they start, and why. */
const MAY_STAY = [["Most of my students are under 18", "a fact in the privacy notice, not a claim about how they learn"]];

/** Not the pronoun: words someone else said, web addresses, the US, and We, the wage label on a labour diagram. */
const unquoted = (t) => t.replace(/"[^"]*"|“[^”]*”/g, '""').replace(/https?:\/\/\S+|\bUS\b/g, "").replace(/(?<=[a-z] )We\b/g, "");

function checkLine(line, where, rules) {
  const out = [];
  for (const [re, why] of rules) {
    const m = (why === WE[1] ? unquoted(line) : line).match(re);
    if (m && !MAY_STAY.some(([start]) => line.trim().startsWith(start))) out.push(`${where}  "${m[0]}"  ${why}`);
  }
  return out;
}

const bodyOf = (text) => text.replace(/^export const meta = \{[\s\S]*?\n\};/, (m) => m.replace(/[^\n]/g, ""));

export function check(slug, text) {
  const rules = [...RULES, WE, ...ARTICLE_RULES].filter(([, why]) => !(slug === LINKS_BY_HAND && why.startsWith("class link")));
  return bodyOf(text)
    .split("\n")
    .flatMap((line, i) => (/^(\*\*)?Sources\b/.test(line) ? [] : checkLine(line, `${slug}:${i + 1}`, rules)));
}

/** The full sentences of a text, links as their words. Headings, labels, link names and sums are left out: those are meant to match. */
function sentences(text) {
  return bodyOf(text)
    .split("\n")
    .filter((l) => !/^(\*\*)?Sources\b|^#/.test(l))
    .flatMap((l) =>
      l
        .replace(/\]\([^)]*\)/g, "")
        .replace(/<[^>]*>|[*_[\]`\\]|^\s*(#+|[-*>]|\d+\.)\s+/g, "")
        .split(/(?<=[.?!:])\s+|\s*\|\s*/),
    )
    .map((s) => s.trim())
    .filter((s) => /[.?!]$/.test(s) && (s.match(/\b[a-z]{2,}\b/gi) ?? []).length >= 4);
}
/** "On 24 marks in 0452" and "On 9 marks in 2281" are the same template. */
const shape = (s) => s.toLowerCase().replace(/\d[\d ,.]*\d|\d/g, "#").replace(/\b(february|march|may|june|october|november)\b(\/| and )?/g, "").replace(/\s+/g, " ").trim();

/** `sources` is [name, [sentence, ...]]. Gives every sentence found in more than MOST of them. */
export function repeats(sources) {
  const at = new Map();
  for (const [name, list] of sources)
    for (const s of list) {
      const k = shape(s);
      if (!at.has(k)) at.set(k, { s, names: new Set() });
      at.get(k).names.add(name);
    }
  return [...at]
    .filter(([k, v]) => v.names.size > MOST && !MAY_REPEAT.has(k))
    .map(([, v]) => `${v.names.size} places  "${v.s}"  the same sentence again and again: ${[...v.names].slice(0, 3).join(", ")} and more`);
}

/** Folders behind a login, and files of Cambridge's own wording or of code words. */
const NOT_PUBLIC = /^(app\/(\(admin\)|\(student\)|api|teach|login|board-lab|farewell|reports|my-subjects)|components\/(admin|auth|board|student|report|notes|notifications|ui|charts|spell)|components\/[A-Z]|lib\/(data|groundwork|island))/;
/** The portal's and the server's own files in lib. A new lib file is read unless it is named here. */
const PORTAL_LIB =
  /^lib\/(access|activity|admin|alert|attention|auth|automation|booking|class|closing|day-message|demo|display|doubled|due|export|fair|farewell|fix|focus|google|grading|homework|ics|import|in-app|in-person|last-start|leads|mark|missed|moments|monthly|note|notif|open-|outgoing|password|paused|performance|photo|portal|practice-feed|profile|push|recording|reminders|reopen|report|retest|schedule|scoring|sent|staff|student|study-pl|subject-att|teacher|test-|upload|watch|welcome|chapter|grade-predictor)/;
const CAMBRIDGE = /^lib\/(past-paper-|paper-uncut|question-text|question-marks|topic-words|topic-scheme|syllabus-data|worked-solutions|chapter)/;

function files(dir, end) {
  return readdirSync(join(SITE, dir), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && end.test(f.name))
    .map((f) => relative(SITE, join(f.parentPath, f.name)))
    .filter((f) => !NOT_PUBLIC.test(f) && !PORTAL_LIB.test(f) && !CAMBRIDGE.test(f))
    .sort();
}

/** The words a visitor can read in a code file: text between tags and strings of four words or more, never comments. */
export function wordsIn(name, code) {
  const src = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const add = (node, text) => {
    const t = text.replace(/&apos;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    if (t.split(" ").length >= 4 && !(/\b(inline-)?flex\b|\b(text|bg|px|py|mt|border|rounded|hover|w|h)-\S/.test(t))) out.push([src.getLineAndCharacterOfPosition(node.getStart()).line + 1, t]);
  };
  const walk = (node) => {
    if (ts.isJsxText(node) || ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node, node.text);
    else if (ts.isTemplateExpression(node)) add(node, node.head.text + node.templateSpans.map((s) => `#${s.literal.text}`).join(""));
    if (ts.isTemplateExpression(node)) node.templateSpans.forEach((s) => walk(s.expression));
    else ts.forEachChild(node, walk);
  };
  walk(src);
  return out;
}
function wordsInJson(text) {
  const out = [];
  const walk = (v) => {
    if (typeof v === "string") {
      if (v.split(" ").length >= 4) out.push([1, v]);
    } else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(JSON.parse(text));
  return out;
}

const args = process.argv.slice(2);
if (args[0] === "--selftest") {
  const missed = [...RULES, WE, ...ARTICLE_RULES].flatMap(([, , bad]) => bad.filter((b) => check("x", b).length === 0));
  const clean = check("x", 'I counted 14 marks in 32 papers.\nThe guide says "We do not review any marking."\nSources: the reports I opened.').length === 0;
  const six = Array.from({ length: MOST + 1 }, (_, i) => [`a${i}`, sentences(`On my pages, ${i + 7} questions are about ratios.`)]);
  const repeat = repeats(six).length === 1 && repeats(six.slice(1)).length === 0;
  const read = wordsIn("x.tsx", 'const a = <p className="mt-4 text-lg">On our past paper pages</p>; // our own old note here').map((x) => x[1]).join() === "On our past paper pages";
  const ok = !missed.length && clean && repeat && read;
  console.log(ok ? `selftest passed, ${RULES.length + ARTICLE_RULES.length + 1} word rules and the repeat count` : `SELFTEST FAILED ${JSON.stringify({ missed, clean, repeat, read })}`);
  process.exit(ok ? 0 : 1);
}

const slugs = args.length ? args : readdirSync(DIR).filter((f) => f.endsWith(".mdx") && !f.startsWith("_")).map((f) => f.slice(0, -4));
const articles = slugs.map((s) => [s, readFileSync(join(DIR, `${s}.mdx`), "utf8")]);
const all = articles.flatMap(([s, text]) => check(s, text));
let pages = [];
if (!args.length) {
  pages = ["app", "components", "lib"]
    .flatMap((d) => files(d, d === "lib" ? /\.(tsx?|json)$/ : /\.tsx?$/))
    .map((f) => [f, (f.endsWith(".json") ? wordsInJson : (t) => wordsIn(f, t))(readFileSync(join(SITE, f), "utf8"))]);
  for (const [f, words] of pages) for (const [n, t] of words) all.push(...checkLine(t, `${f}:${n}`, [...RULES, WE]));
  all.push(...repeats([...articles.map(([s, text]) => [s, sentences(text)]), ...pages.map(([f, words]) => [f, words.flatMap(([, t]) => sentences(t))])]));
}
console.log(all.length ? all.join("\n") : `clean: ${slugs.length} articles${pages.length ? ` and ${pages.length} files of pages` : ""}`);
process.exit(all.length ? 1 : 0);
