/**
 * Reads the questions, parts and marks out of a question paper's own words, so
 * an uploaded PDF can be marked part by part ("1(a) of 4") instead of as one
 * total. Pure: no browser, no PDF library, so it can be tested on every past
 * paper (scripts/check-paper-parts.mjs).
 *
 * It never guesses silently: what it finds is compared with the total printed
 * on the paper, and `problems` says in plain words what to look at.
 */

/** One line of a page: where it starts, how far down, and its words. */
export type PaperLine = { x: number; y: number; text: string };

export interface PaperPart {
  /** Unique inside the paper: "1a", "2bii", "3". */
  id: string;
  /** As a student writes it: "1(a)", "2(b)(ii)", "3". */
  label: string;
  /** The question it belongs to: 1, 2, 3. */
  q: number;
  marks: number;
  /** What is being tested. Empty until known. */
  topic: string;
}
/** "Section B: answer one question": how many of these questions a student answers. */
export interface PaperChoice {
  pick: number;
  qs: number[];
}
export interface PaperParts {
  parts: PaperPart[];
  choices: PaperChoice[];
}
export interface ReadPaper extends PaperParts {
  /** The total printed on the paper, when it says one. */
  printed: number | null;
  /** "0452_s24_12" when the paper names itself in its footer. */
  paper: string | null;
  /** Each part's own words, for finding its topic. */
  words: Record<string, string>;
  /** Multiple choice: numbered questions with options and no marks. */
  mcq: boolean;
  problems: string[];
}

const WORD: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
const MARK = /\[\s*(\d{1,3})\s*(?:marks?)?\s*\]|\(\s*(\d{1,3})\s*marks?\s*\)/gi;
/** Lines that are never part of a question. */
const FURNITURE = /^(BLANK PAGE|\[?Turn over|©|\*.*\*$|Permission to reproduce)/i;
const COVER = /You must answer on|INSTRUCTIONS\b|Candidate (name|number)/i;

/** Marks a student can score: every compulsory question, plus the best `pick` of each choice. */
export function marksOf(p: PaperParts): number {
  const byQ = new Map<number, number>();
  for (const x of p.parts) byQ.set(x.q, (byQ.get(x.q) ?? 0) + x.marks);
  let sum = 0;
  const inChoice = new Set(p.choices.flatMap((c) => c.qs));
  for (const [q, m] of byQ) if (!inChoice.has(q)) sum += m;
  for (const c of p.choices) sum += c.qs.map((q) => byQ.get(q) ?? 0).sort((a, b) => b - a).slice(0, c.pick).reduce((a, b) => a + b, 0);
  return sum;
}

/** The paper's own name, from its footer: "9708/22/M/J/24" is 9708_s24_22. */
function paperName(all: string): string | null {
  const m = all.match(/\b(\d{4})\/(\d{2})\/(F\/M|M\/J|O\/N)\/(\d{2})\b/);
  return m ? `${m[1]}_${{ "F/M": "m", "M/J": "s", "O/N": "w" }[m[3] as "M/J"]}${m[4]}_${m[2]}` : null;
}

/** A line that could start question `v`, and how sure that is. */
type Start = { v: number; x: number; page: number; line: number; named: boolean };

/** "1", "1.", "Question 1": the question number a line opens with, or null. */
function questionAt(t: string): { v: number; rest: string; named: boolean } | null {
  const n = t.match(/^(Question\s+|Q\s?)?(\d{1,2})(?:[.):](?!\d)|(?=\s|$))\s*/i);
  if (!n || /^\d+ (?:marks?|minutes?|hours?|%)/i.test(t)) return null;
  const rest = t.slice(n[0].length);
  // A bare number is a page number or a cell of a table, unless it says "Question".
  if (!rest && /^\d{1,2}\.\s*$/.test(t)) return { v: Number(n[2]), rest, named: false }; // "5." alone, its words on the next line
  if (n[1] ? rest && !/^[("‘“A-Z]/.test(rest) : !/^[("‘“A-Z*•]/.test(rest)) return null;
  return { v: Number(n[2]), rest, named: !!n[1] };
}
/** One space between words, without the margin warning that shares a line with some marks. */
const tidy = (t: string) => t.replace(/DO NOT WRITE IN THIS MARGIN/g, " ").replace(/[ \t\u00a0]+/g, " ").trim();

export function readPaperParts(input: PaperLine[][]): ReadPaper {
  const all = input.flat().map((l) => tidy(l.text)).join("\n");
  const printed = Number(all.match(/total (?:number of )?marks? for this paper is\s*:?\s*(\d{1,3})/i)?.[1] ?? all.match(/(?:Total|Maximum) marks?\s*:?\s*(\d{1,3})\b/i)?.[1] ?? all.match(/\bminutes?\s*[^\w\s]?\s*(\d{1,3}) marks?\b/i)?.[1] ?? 0) || null;
  // "Section A: Multiple choice (8 marks)": the marks are said once for the section, not beside each question.
  const quick = Number(all.match(/multiple choice\s*[([]\s*(\d{1,2})\s*marks?/i)?.[1] ?? 0) || null;
  const pages = input.map((page) => {
    const text = page.map((l) => l.text).join("\n");
    return COVER.test(text) && !/\[\s*\d{1,2}\s*\]/.test(text) ? [] : page.map((l) => ({ ...l, text: tidy(l.text) })).filter((l) => l.text && !FURNITURE.test(l.text));
  });

  // Numbers also sit in tables, notes and numbered instructions. So every
  // possible first question is tried, and the reading where the questions
  // really carry marks (and add up to the printed total) wins.
  const starts: Start[] = pages.flatMap((page, p) => page.flatMap((l, i) => {
    const n = questionAt(l.text);
    return n ? [{ v: n.v, x: l.x, page: p, line: i, named: n.named }] : [];
  }));
  const named = starts.filter((s) => s.named);
  const firsts = (from: Start[]) => from.filter((s, i) => from.findIndex((o) => o.v === s.v && Math.abs(o.x - s.x) < 6) === i || s.v === 1).slice(0, 24);
  const tries = [read(pages, starts, null), ...firsts(named).map((s) => read(pages, named, s)), ...firsts(starts).map((s) => read(pages, starts, s))].map((r) => withQuick(r, quick)).map((r) => {
    // A one mark each section with no marks printed: the paper's total says exactly that many are missing.
    const n = Math.min(...r.parts.map((p) => p.q)) - 1;
    return printed && printed - marksOf(r) === n ? withQuick(r, n) : r;
  });
  const score = (r: Reading) => {
    const has = new Set(r.parts.map((p) => p.q));
    return (printed && marksOf(r) === printed ? 1000 : 0) + (r.mcq ? 500 : 0) + has.size * 10 + r.parts.length - r.qs.filter((q) => !has.has(q)).length * 12 + Object.keys(r.words).length / 100;
  };
  // Cambridge multiple choice says so on the front: one mark a question, all of them. Never when marks are printed beside questions.
  const front = tidy(input[0]?.map((l) => l.text).join(" ") ?? "");
  if (printed && printed <= 40 && /multiple choice/i.test(front) && !tries.some((t) => !t.mcq && t.parts.length > 1)) tries.push({ parts: Array.from({ length: printed }, (_, i) => ({ id: `${i + 1}`, label: `${i + 1}`, q: i + 1, marks: 1, topic: "" })), choices: [], words: tries.reduce((a, b) => (b.qs.length > a.qs.length ? b : a)).words, qs: [], mcq: true });
  const best = tries.reduce((a, b) => (score(b) > score(a) ? b : a));

  const out: ReadPaper = { parts: best.parts, choices: best.choices, printed, paper: paperName(all), words: best.words, mcq: best.mcq, problems: [] };
  if (!out.parts.length) out.problems.push("No question marks were found in this file.");
  const silent = best.qs.filter((n) => !out.parts.some((p) => p.q === n));
  if (out.parts.length && silent.length) out.problems.push(`No marks found for question ${silent.join(", ")}.`);
  const sum = marksOf(out);
  // Papers start at 1. One that seems not to is missing its first questions, unless the total says otherwise.
  const first = Math.min(...out.parts.map((p) => p.q));
  if (out.parts.length && first > 1 && !silent.length && sum !== printed) out.problems.push(`No marks found before question ${first}.`);
  if (out.parts.length && printed && sum !== printed) out.problems.push(`The parts add up to ${sum}, but the paper says ${printed}.`);
  return out;
}

type Reading = PaperParts & { words: Record<string, string>; qs: number[]; mcq: boolean };

/** Adds the multiple choice section at the front of a paper, its marks shared equally, when it fits exactly. */
function withQuick(r: Reading, marks: number | null): Reading {
  const n = Math.min(...r.parts.map((p) => p.q)) - 1;
  if (!marks || r.mcq || !Number.isFinite(n) || n < 1 || marks % n) return r;
  const front = Array.from({ length: n }, (_, i) => ({ id: `${i + 1}`, label: `${i + 1}`, q: i + 1, marks: marks / n, topic: "" }));
  return { ...r, parts: [...front, ...r.parts] };
}

/** One reading of the paper, taking `from` as its first question. */
function read(pages: PaperLine[][], starts: Start[], from: Start | null): Reading {
  const parts: PaperPart[] = [];
  const words: Record<string, string> = {};
  const choices: PaperChoice[] = [];
  const qs: number[] = [];
  let q = 0, a = "", r = "", options = 0;
  let choice: PaperChoice | null = null;
  const at = new Map(starts.map((s) => [`${s.page}:${s.line}`, s]));
  const add = (marks: number) => {
    const id = `${q}${a}${r}`;
    const have = parts.find((p) => p.id === id);
    if (have) have.marks += marks;
    else parts.push({ id, label: `${q}${a ? `(${a})` : ""}${r ? `(${r})` : ""}`, q, marks, topic: "" });
  };
  const startQ = (n: number) => {
    q = n; a = ""; r = "";
    qs.push(n);
    choice?.qs.push(n);
  };

  pages.forEach((page, pi) => page.forEach((line, li) => {
    let t = line.text;
    // "Section B" ends the last choice; "Answer one question" starts one.
    // A mark beside a section's name is the section's, not a part's.
    if (/^section [A-E]\b/i.test(t)) choice = null;
    const pick = t.match(/^(?:section [A-E]\b.{0,20}?)?answer (?:only |any )?(one|two|three|four)(?: of the| other)? questions?\b/i);
    if (pick) {
      choice = { pick: WORD[pick[1].toLowerCase()], qs: [] };
      choices.push(choice);
      return;
    }
    if (/^section [A-E]\b/i.test(t)) return;
    if (/^answer all\b/i.test(t)) choice = null;

    const s = at.get(`${pi}:${li}`);
    if (s && (s === from || (q && s.v === q + 1 && (s.named || !from || Math.abs(s.x - from.x) < 8)))) {
      startQ(s.v);
      t = questionAt(t)!.rest;
    }
    if (!q && !from && /^\(a\)/.test(t)) startQ(1);
    if (!q) return;
    const l = t.match(/^\(([a-h])\)\s*|^([a-h])\)\s+/);
    if (l) {
      a = l[1] ?? l[2]; r = "";
      t = t.slice(l[0].length);
    }
    const ro = t.match(/^\((x|ix|iv|v?i{0,3})\)\s*/);
    if (ro && ROMAN.includes(ro[1])) {
      r = ro[1];
      t = t.slice(ro[0].length);
    }
    if (/^[A-D]\s+\S/.test(t)) options++;
    const id = `${q}${a}${r}`;
    words[id] = `${words[id] ?? ""} ${t.replace(MARK, "").replace(/[.…_]{4,}/g, " ")}`.trim();
    const found = [...t.matchAll(MARK)].reduce((n, m) => n + Number(m[1] ?? m[2]), 0);
    if (found) add(found);
  }));

  // Multiple choice prints no marks: one each.
  const mcq = !parts.length && qs.length >= 5 && options >= qs.length;
  if (mcq) parts.splice(0, parts.length, ...qs.map((n) => ({ id: `${n}`, label: `${n}`, q: n, marks: 1, topic: "" })));
  const real = choices.filter((c) => c.qs.length > c.pick);
  // "5 ... 6 ... [20]": two questions to choose from, with the marks printed once.
  for (const c of real) {
    const known = parts.filter((p) => c.qs.includes(p.q));
    const totals = new Set(c.qs.map((n) => known.filter((p) => p.q === n).reduce((x, p) => x + p.marks, 0)).filter(Boolean));
    if (totals.size === 1) for (const n of c.qs) if (!known.some((p) => p.q === n)) parts.push({ id: `${n}`, label: `${n}`, q: n, marks: [...totals][0], topic: "" });
  }
  parts.sort((x, y) => x.q - y.q);
  return { parts, choices: real, words, qs, mcq };
}

/** Puts a page's loose words back into lines, top to bottom. */
export function linesFrom(items: Array<{ str: string; x: number; y: number; w: number; size: number }>): PaperLine[] {
  const rows: Array<{ y: number; items: typeof items }> = [];
  for (const it of [...items].filter((i) => i.str.trim()).sort((m, n) => m.y - n.y || m.x - n.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - it.y) < 4) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  return rows.map((row) => {
    const xs = row.items.sort((m, n) => m.x - n.x);
    let text = "", end = -Infinity;
    for (const i of xs) {
      text += (text && i.x - end > i.size * 0.15 ? " " : "") + i.str;
      end = i.x + i.w;
    }
    return { x: xs[0].x, y: row.y, text };
  });
}
