/**
 * The matching rules behind both search boxes (components/SiteSearch.tsx and
 * components/past-papers/PaperSearch.tsx). Pure: words and rows go in, ordered
 * rows come out. scripts/check-search.mjs runs the real searches against it.
 */
import type { SearchRow } from "@/lib/past-papers";
import type { SiteKind, SiteRow } from "@/lib/site-search";

/* ---------- Words ---------- */

/** Phrases that mean one thing, turned into one word before anything is split. Order matters. */
const PHRASES: Array<[RegExp, string]> = [
  [/[’']/g, ""],
  [/\bas and a(?:2)? levels?\b/g, " aslevel alevel "],
  [/\bas and al\b/g, " aslevel alevel "],
  [/\ba[\s-]*levels?\b/g, " alevel "],
  [/\bas[\s-]*levels?\b/g, " aslevel "],
  [/\bas (?=accounting|business|economics|papers?|past\b)|(?<=\b\d{4} )as\b/g, " aslevel "],
  [/\bo[\s-]*levels?\b/g, " olevel "],
  [/\bfeb(?:ruary)?\s*(?:\/|and|-)?\s*mar(?:ch)?\b|\bf\/m\b/g, " march "],
  [/\bmay\s*(?:\/|and|-)?\s*june?\b|\bm\/j\b/g, " june "],
  [/\boct(?:ober)?\s*(?:\/|and|-)?\s*nov(?:ember)?\b|\bo\/n\b/g, " november "],
  [/\bpast[\s-]*(?:exam\s+)?papers?\b/g, " pastpaper "],
  [/\bpapers?\s*([1-4])\b|\bp\s*([1-4])\b/g, " p$1$2 "],
  [/\bpapers?\s*([1-4])([1-9])\b|\bp\s*([1-4])([1-9])\b/g, " p$1$3 v$2$4 "],
  [/\bvariants?\s*(\d)\b|\bv\s*(\d)\b/g, " v$1$2 "],
  [/\bbreak[\s-]*even\b/g, " breakeven "],
  [/\b(?:mark(?:ing)?[\s-]*schemes?|answer keys?)\b/g, " markscheme "],
  [/\bmultiple[\s-]*choices?\b|\bmcqs\b/g, " mcq "],
  [/\breviews? of marking\b|\bre[\s-]?(?:mark|check)(?:s|ing)?\b/g, " remark "],
  [/\b(?:sit|take)(?:ting|ing)? (?:it )?again\b|\bre[\s-]?(?:take|sit)s?\b|\bre(?:tak|sitt)ing\b/g, " resit "],
  [/\bdate[\s-]*sheets?\b|\btime[\s-]*tables?\b|\bexam dates?\b|\bexams? schedule\b/g, " timetable "],
  [/\bkey[\s-]*(?:terms?|words?)\b|\bdefinitions?\b|\bdefine\b|\bmeanings?\b|\bglossary\b/g, " keyterm "],
  [/\bworked (?:solutions?|answers?|examples?)\b|\bsolutions?\b/g, " worked "],
  [/\b(?:with)?out (?:a )?school\b/g, " private "],
];

/** One word that says the same as another. Old and new Business codes count as one syllabus. */
const SAME: Record<string, string> = {
  "7081": "7115",
  "0264": "0450",
  boundary: "threshold",
  boundarie: "threshold",
  gcse: "igcse",
  ol: "olevel",
  al: "alevel",
  a2: "alevel",
  may: "june",
  october: "november",
  oct: "november",
  nov: "november",
  february: "march",
  feb: "march",
  jan: "january",
  acc: "accounting",
  account: "accounting",
  accountancy: "accounting",
  eco: "economic",
  econ: "economic",
  bus: "business",
  formulae: "formula",
  tuition: "class",
  tutor: "class",
  teacher: "class",
  academy: "class",
  coaching: "class",
  lesson: "class",
  classe: "class",
  solved: "worked",
  topical: "topic",
  topicwise: "topic",
  chapterwise: "topic",
  register: "registration",
  registering: "registration",
};

/** Words that carry nothing in a search. */
const FILLER = new Set(
  "as a an the of in for how to what is are my and or cambridge cie caie i do does can with on at by it from me you much many when where which get find pdf free download online latest all".split(" "),
);

/** "fees" and "fee", "ratios" and "ratio". Words like business and analysis stay whole. */
const single = (w: string) => (w.length > 3 && /[^sui]s$/.test(w) ? w.slice(0, -1) : w);

/** The words of a text, every phrase and spelling brought to one form. */
export function wordsOf(text: string): string[] {
  let s = ` ${text.toLowerCase()} `;
  for (const [from, to] of PHRASES) s = s.replace(from, to);
  return s
    .split(/[^a-z0-9*]+/)
    .filter(Boolean)
    .map(single)
    .map((w) => (Object.hasOwn(SAME, w) ? SAME[w] : w));
}

/** Words in a search that also stand for something else, tried together: "cost" is a topic and a fee. */
const ALSO: Record<string, string[]> = { cost: ["fee"], price: ["fee"], charge: ["fee"], note: ["guide"] };

const MONTHS = new Set(["june", "november", "march"]);
const isYear = (w: string) => /^20[12]\d$/.test(w);
const isCode = (w: string) => /^\d{4}$/.test(w) && !isYear(w);
const isNumber = (w: string) => /^[pv]?\d+$/.test(w);

export interface Asked {
  /** Every one of these must be in a row. */
  must: string[];
  /** Years and exam series: they lift the rows they fit and never take one away. */
  when: string[];
}
export function readSearch(q: string): Asked {
  const all = [...new Set(wordsOf(q))];
  const when = all.filter((w) => MONTHS.has(w) || isYear(w));
  const rest = all.filter((w) => !when.includes(w));
  const kept = rest.filter((w) => !FILLER.has(w));
  // "online" alone is still a search.
  return { must: kept.length ? kept : rest.filter((w) => w.length > 1), when };
}

/* ---------- Papers ---------- */

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const FILE_NAME = /^(\d{4})_([msw])(\d{2})(?:_(?:qp|ms|in))?(?:_(\d{1,2}))?$/;
const SERIES_FROM_FILE: Record<string, string> = { m: "fm", s: "mj", w: "on" };
/** True for every paper, so they narrow nothing. */
const ANY_PAPER = new Set(["pastpaper", "paper", "markscheme", "answer", "question", "exam", "worked"]);

const paperWords = new WeakMap<SearchRow, string[]>();
const wordsOfPaper = (r: SearchRow) => {
  let w = paperWords.get(r);
  if (!w) paperWords.set(r, (w = [...new Set(wordsOf(r.w))]));
  return w;
};

/**
 * Papers for what was typed: the code printed on it (2281/12/M/J/25), its file
 * name (2281_s25_qp_12) or plain words (economics june 2024 paper 2).
 */
export function matchPapers(rows: SearchRow[], q: string): SearchRow[] {
  const raw = q.trim().toLowerCase();
  if (!raw) return [];
  const f = raw.replace(/\.pdf$/, "").match(FILE_NAME);
  // Without a paper number ("2281_s25") the code alone would match every 2281 paper: list that series instead.
  const series = (x: RegExpMatchArray) => rows.filter((r) => r.w.includes(`${x[1]}_${x[2]}${x[3]}`));
  if (f && !f[4]) return series(f);
  // The new Business codes have no papers of their own yet: 7081/12 finds the 7115 papers.
  const sq = (f ? `${f[1]}${f[4]}${SERIES_FROM_FILE[f[2]]}${f[3]}` : squash(raw)).replace(/^7081/, "7115").replace(/^0264/, "0450");
  if (/^\d{4}/.test(sq)) {
    const hits = rows.filter((r) => squash(r.c).startsWith(sq));
    if (hits.length) return hits;
    if (f) return series(f);
  }
  const { must, when } = readSearch(raw);
  const words = [...must, ...when].filter((w) => !ANY_PAPER.has(w));
  if (!words.length) return [];
  return rows.filter((r) => {
    const mine = wordsOfPaper(r);
    return words.every((t) => (isNumber(t) ? mine.includes(t) : mine.some((w) => w.startsWith(t))));
  });
}

/* ---------- The rest of the site ---------- */

/** What every row of a kind answers to, so the list does not repeat it row by row. */
const KIND_WORDS: Record<SiteKind, string> = {
  Article: "guide article",
  "Questions by topic": "question topic pastpaper",
  "Most repeated topics": "topic pastpaper common important repeated chapter",
  "Grade thresholds": "threshold grade mark needed",
  Syllabus: "syllabus topic checklist",
  Tool: "tool",
  Guide: "guide",
  "Key term": "keyterm",
  "Exam dates": "exam timetable day",
  Question: "question",
  "Past papers": "pastpaper paper exam markscheme question",
  "Worked solution": "worked answer question pastpaper",
  Page: "",
};

/** Words that say which kind of page is wanted. */
const WANTS: Array<[(w: string) => boolean, SiteKind[]]> = [
  [(w) => w === "threshold" || w === "grade", ["Grade thresholds"]],
  [(w) => w === "pastpaper" || w === "markscheme" || /^[pv]\d$/.test(w), ["Past papers"]],
  [(w) => w === "timetable" || w === "exam", ["Exam dates"]],
  [(w) => w === "keyterm", ["Key term"]],
  [(w) => ["fee", "registration", "private", "resit", "remark", "result"].includes(w), ["Guide"]],
  [(w) => w === "syllabus" || w === "checklist", ["Syllabus"]],
  [(w) => w === "topic" || w === "question", ["Questions by topic"]],
  [(w) => ["calculator", "formula", "diagram", "planner", "countdown", "predictor", "format"].includes(w), ["Tool"]],
  [(w) => w === "worked", ["Worked solution"]],
  [(w) => w === "note" || w === "guide", ["Article"]],
];

interface Known {
  r: SiteRow;
  title: string[];
  /** The small line, and the words of its kind. */
  line: string[];
  /** Everything else it answers to. */
  other: string[];
  /** The series a row is about: ["june", "2025"]. */
  when: string[];
}
const known = new WeakMap<SiteRow[], { rows: Known[]; vocabulary: string[] }>();
function indexOf(rows: SiteRow[]) {
  let x = known.get(rows);
  if (!x) {
    const list = rows.map((r) => ({
      r,
      title: wordsOf(r.t),
      line: wordsOf(`${r.s} ${KIND_WORDS[r.k]}`),
      other: wordsOf(r.w),
      when: r.y ? wordsOf(r.y) : [],
    }));
    const vocabulary = [...new Set(list.flatMap((k) => [...k.title, ...k.line, ...k.other]))];
    known.set(rows, (x = { rows: list, vocabulary }));
  }
  return x;
}

/** Short words that would open the wrong ones: "fee" is not feedback, "class" is not classification. */
const WHOLE = new Set(["fee", "exam", "class", "alevel", "aslevel", "olevel"]);
const has = (words: string[], t: string) => (isNumber(t) || WHOLE.has(t) ? words.includes(t) : words.some((w) => w.startsWith(t)));

/** A word in the title counts most, then the small line, then the hidden words. */
function pointsFor(k: Known, t: string): number {
  let best = 0;
  for (const x of [t, ...(ALSO[t] ?? [])]) {
    const p = has(k.title, x) ? (/^p\d$/.test(x) ? 10 : k.title.includes(x) ? 6 : 5) : has(k.line, x) ? 3 : has(k.other, x) ? 1 : 0;
    best = Math.max(best, p);
  }
  return best;
}

/** One letter wrong, missing, extra or swapped. */
function nearlySame(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export interface Hit {
  r: SiteRow;
  points: number;
}
export interface Found {
  hits: Hit[];
  papers: SearchRow[];
  /** Nothing held every word, so these hold most of them. */
  closest: boolean;
  /** The one row that answers the search, with its answer. */
  best: { r: SiteRow; answer: string } | null;
  /** The groups to show, best first. "papers" is the list of single papers. */
  order: Array<SiteKind | "papers">;
}

/** The answer a row gives on this day, or null once its date has gone by. */
export const answerOn = (r: SiteRow, day: string): string | null => r.a?.find(([until]) => !until || day <= until)?.[1] ?? null;

export function search(site: SiteRow[], allPapers: SearchRow[], q: string, day: string): Found {
  const { rows, vocabulary } = indexOf(site);
  const asked = readSearch(q);
  const wants = new Set(asked.must.flatMap((w) => WANTS.filter(([is]) => is(w)).flatMap(([, kinds]) => kinds)));

  const run = (must: string[]): Hit[] => {
    if (!must.length && !asked.when.length) return [];
    const hits: Hit[] = [];
    for (const k of rows) {
      // A page about one series shows only when that series is asked for.
      if (k.when.length && (!asked.when.length || !asked.when.every((w) => k.when.includes(w)))) continue;
      if (!must.length && !k.when.length && !asked.when.some((w) => k.title.includes(w))) continue;
      let points = 0;
      let all = true;
      for (const t of must) {
        const p = pointsFor(k, t);
        if (!p) {
          all = false;
          break;
        }
        points += p;
      }
      if (!all) continue;
      if (wants.has(k.r.k)) points += 6;
      if (k.when.length) points += 3 * asked.when.length;
      // The page named exactly what was typed.
      if (must.length && k.title.filter((w) => !FILLER.has(w)).every((w) => must.includes(w))) points += 3;
      hits.push({ r: k.r, points });
    }
    // Sorting keeps the list's own order for equal points.
    return hits.sort((a, b) => b.points - a.points);
  };

  let papers = matchPapers(allPapers, q);
  // A paper named in full needs no other pages around it.
  const named = papers.length > 0 && asked.must.some((w) => /^p\d$/.test(w)) && asked.must.some(isCode) && asked.when.length > 0;
  const code = papers.length > 0 && /^\d{4}[/_ ]?\d{1,2}[/_ ]?[a-z]/i.test(q.trim());
  let must = asked.must;
  let hits = named || code ? [] : run(must);
  let closest = false;

  if (!hits.length && !papers.length) {
    // One letter off, in a word the site does not know at all.
    must = must.map((t) => {
      if (t.length < 5 || isNumber(t) || vocabulary.some((v) => v.startsWith(t))) return t;
      return vocabulary.find((v) => v.length >= 5 && nearlySame(t, v)) ?? vocabulary.find((v) => v.length > t.length && nearlySame(t, v.slice(0, t.length))) ?? t;
    });
    hits = run(must);
    if (!hits.length) papers = matchPapers(allPapers, [...must, ...asked.when].join(" "));
    // Then let go of the least known word, one at a time.
    while (!hits.length && !papers.length && must.length > 1) {
      const count = (t: string) => rows.filter((k) => pointsFor(k, t)).length;
      const least = must.reduce((a, b) => (count(b) < count(a) ? b : a));
      must = must.filter((t) => t !== least);
      hits = run(must);
      closest = true;
    }
  }

  // Best answer: the top row holds one, it is about what was named and the year asked for, and nothing comes near it.
  const top = hits[0];
  const inTitle = top && must.some((t) => has(wordsOf(top.r.t), t));
  const answer = inTitle && !closest ? answerOn(top.r, day) : null;
  const about = answer ? wordsOf(answer) : [];
  const clear = !!answer && top.points - (hits[1]?.points ?? 0) >= 2 && asked.when.every((w) => about.includes(w));
  const best = clear ? { r: top.r, answer: answer! } : null;

  const rest = best ? hits.slice(1) : hits;
  const order: Found["order"] = [...new Set(rest.map((h) => h.r.k))];
  if (papers.length) {
    // Single papers lead when a paper, a series or a year was asked for, and follow the page that lists them.
    const paperAsked = asked.must.some((w) => /^p\d$/.test(w)) && asked.when.length > 0;
    const wanted = asked.must.some((w) => /^[pv]\d$/.test(w)) || asked.when.length > 0;
    const at = !order.length || named || code || paperAsked ? 0 : wanted ? (order[0] === "Past papers" || best ? 1 : 0) : order.length;
    order.splice(Math.min(at, order.length), 0, "papers");
  }
  return { hits: rest, papers, closest, best, order };
}
