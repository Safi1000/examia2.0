/**
 * Key term pages: /key-terms and /key-terms/<slug>.
 *
 * Every definition, question and tip comes word for word from my own flashcard
 * decks (mobile-1.2/src/data/decks), which were written by me and checked
 * against the syllabus. lib/key-terms.json is built from them by a copy script,
 * so nothing there is written fresh. The one exception is EXAMPLES below: short
 * worked examples with my own figures. One page per term; where the same term is
 * taught at more than one level, each level keeps its own wording.
 */
import raw from "@/lib/key-terms.json";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { syllabusByCode } from "@/lib/syllabus";
import { topicalFor } from "@/lib/topical";

export type TermGroup = "Accounting" | "Business" | "Economics";
export const TERM_GROUPS: TermGroup[] = ["Accounting", "Business", "Economics"];

/** The six decks and the syllabus codes each one covers. */
const DECKS: Record<string, { label: string; codes: string; subject: TermGroup; stage: "igcse" | "a" }> = {
  "0452": { label: "IGCSE and O Level Accounting", codes: "0452, 7707", subject: "Accounting", stage: "igcse" },
  "0455": { label: "IGCSE and O Level Economics", codes: "0455, 2281", subject: "Economics", stage: "igcse" },
  "0264": { label: "IGCSE and O Level Business", codes: "0264, 7081", subject: "Business", stage: "igcse" },
  "9706": { label: "AS and A Level Accounting", codes: "9706", subject: "Accounting", stage: "a" },
  "9708": { label: "AS and A Level Economics", codes: "9708", subject: "Economics", stage: "a" },
  "9609": { label: "AS and A Level Business", codes: "9609", subject: "Business", stage: "a" },
};

/** What students type, one per term. */
const H1: Record<string, string> = {
  "opportunity-cost": "What is opportunity cost?",
  "gdp": "What is GDP?",
  "economies-of-scale": "What are economies of scale?",
  "monopoly": "What is a monopoly?",
  "externalities": "What are externalities?",
  "division-of-labour": "What is division of labour?",
  "monetary-policy": "What is monetary policy?",
  "supply-side-policy": "What is supply side policy?",
  "money-supply": "What is the money supply?",
  "liquidity": "What is liquidity?",
  "working-capital": "What is working capital?",
  "market-segmentation": "What is market segmentation?",
  "stakeholders": "What is a stakeholder?",
  "franchise": "What is a franchise?",
  "limited-liability": "What is limited liability?",
  "just-in-time": "What is just in time (JIT)?",
  "sole-trader": "What is a sole trader?",
  "contribution": "What is contribution?",
  "goodwill": "What is goodwill?",
  "net-book-value": "What is net book value?",
  "net-realisable-value": "What is net realisable value?",
  "credit-note-and-debit-note": "Credit note and debit note: what is the difference?",
  "direct-and-indirect-costs": "What are direct and indirect costs?",
  "fixed-and-variable-costs": "What are fixed and variable costs?",
  "mark-up-and-margin": "Mark up and margin: what is the difference?",
  "bonus-issue-and-rights-issue": "Bonus issue and rights issue: what is the difference?",
  "time-value-of-money": "What is the time value of money?",
};

/** A worked example with my own figures, shown under the first definition, for terms people look up with numbers. */
export const EXAMPLES: Record<string, string> = {
  "contribution":
    "A mug sells for $8 and its variable cost is $5, so the contribution is $3 per mug. Sell 1,000 mugs and total contribution is $3,000. If fixed costs are $2,000, the profit is $1,000.",
};

/** Real exam questions that use the word, one or two a term. Each has its official answer and a reason on file. */
export const QUESTIONS: Record<string, string[]> = {
  "opportunity-cost": ["0455_w25_13#2", "0455_w25_11#2"],
  "gdp": ["0455_w22_13#20", "0455_w24_12#17"],
  "economies-of-scale": ["0455_w25_11#14", "0455_m23_12#15"],
  "monopoly": ["0455_m24_12#16", "0455_w25_13#16"],
  "externalities": ["0455_m25_12#9", "0455_w24_12#9"],
  "monetary-policy": ["0455_s25_11#19", "0455_w25_11#19"],
  "supply-side-policy": ["0455_w25_11#20", "0455_s25_11#20"],
  "money-supply": ["0455_w24_12#18"],
  "division-of-labour": ["0455_w23_11#27", "0455_s25_11#27"],
  "limited-liability": ["0452_w22_12#20", "0452_w24_11#23"],
  "sole-trader": ["0452_m25_12#21", "0452_s24_12#20"],
  "net-realisable-value": ["0452_s24_11#18", "0452_m24_12#18"],
  "credit-note-and-debit-note": ["0452_w25_12#6"],
  "direct-and-indirect-costs": ["0452_s24_11#29", "0452_w23_11#29"],
  "fixed-and-variable-costs": ["0455_s25_12#13", "0455_w24_11#15"],
  "mark-up-and-margin": ["0452_w24_11#29", "0452_s24_12#30"],
  "contribution": ["9706_w25_11#27", "9706_w25_12#28"],
  "just-in-time": ["9706_w24_13#23", "9706_s23_11#24"],
  "bonus-issue-and-rights-issue": ["9706_w24_13#19"],
  "liquidity": ["0452_w22_12#18"],
};

export interface TermCard {
  q: string;
  a: string;
  tipLabel: string;
  tip: string;
  topic: string;
}
export interface TermLevel {
  deck: string;
  label: string;
  codes: string;
  cards: TermCard[];
}
export interface KeyTerm {
  slug: string;
  term: string;
  h1: string;
  group: TermGroup;
  levels: TermLevel[];
  articles: string[];
  title: string;
  description: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function splitTip(tip: string): { tipLabel: string; tip: string } {
  const m = tip.match(/^(Exam tip|Common mistake|Tip):\s*([\s\S]*)$/);
  return m ? { tipLabel: m[1], tip: cap(m[2].trim()) } : { tipLabel: "Exam tip", tip: cap(tip.trim()) };
}

function trimTo(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "") + "…";
}

type RawTerm = (typeof raw)[number];

function build(t: RawTerm): KeyTerm {
  const levels: TermLevel[] = t.levels
    .map((l) => {
      const d = DECKS[l.deck];
      return {
        deck: l.deck,
        label: d.label,
        codes: d.codes,
        cards: l.cards.map((c) => ({ q: c.q, a: c.a, topic: c.topic, ...splitTip(c.tip) })),
      };
    })
    .sort((a, b) => (DECKS[a.deck].stage === DECKS[b.deck].stage ? 0 : DECKS[a.deck].stage === "igcse" ? -1 : 1));
  // The IGCSE card for GDP defines real GDP per head, so the A Level definition of GDP itself leads the page.
  const shown = t.slug === "gdp" ? [...levels].reverse() : levels;
  const stages = new Set(levels.map((l) => DECKS[l.deck].stage));
  const levelText = stages.size === 2 ? "IGCSE, O Level and A Level" : stages.has("igcse") ? "IGCSE and O Level" : "AS and A Level";
  const subjects = [...new Set(levels.map((l) => DECKS[l.deck].subject))];
  const subjectText = subjects.join(" and ");
  const full = `${t.term} Definition: ${levelText} ${subjectText}`;
  const title = full.length <= 60 ? full : `${t.term} Definition: ${subjectText}`;
  const first = shown[0].cards[0];
  const description = trimTo(`${first.a} Definition, exam tip and past paper questions for ${levelText} ${subjectText}.`, 158);
  return {
    slug: t.slug,
    term: t.term,
    h1: H1[t.slug] ?? `What is ${t.term.toLowerCase()}?`,
    group: t.group as TermGroup,
    levels: shown,
    articles: t.articles,
    title,
    description,
  };
}

const cardCount = (t: RawTerm) => t.levels.reduce((n, l) => n + l.cards.length, 0);

/**
 * A page goes live only when it has more than one definition to show, or a full
 * guide to send the reader to. One short card on its own would be a thin page.
 */
export const KEY_TERMS: KeyTerm[] = (raw as RawTerm[]).filter((t) => cardCount(t) >= 2 || t.articles.length > 0).map(build);
export const keyTermBySlug = (slug: string) => KEY_TERMS.find((t) => t.slug === slug) ?? null;
/** The next term in the same subject; after the last, the first again. */
export function nextTerm(t: KeyTerm): KeyTerm | null {
  const mine = KEY_TERMS.filter((o) => o.group === t.group);
  const after = mine[(mine.findIndex((o) => o.slug === t.slug) + 1) % mine.length];
  return after.slug === t.slug ? null : after;
}
export const KEY_TERMS_UPDATED = "2026-12-29";

/** Past paper questions filed under the topic a card belongs to. */
export function practiceFor(deck: string, topic: string): { href: string; name: string; count: number } | null {
  const p = PAST_PAPER_SYLLABI.find((x) => x.code === deck || x.next?.code === deck);
  if (!p) return null;
  const e = topicalFor(p.code).find((x) => x.sub.num === topic);
  if (!e || e.questions.length === 0) return null;
  return { href: `/past-papers/${p.slug}/topics/${e.slug}`, name: e.sub.name, count: e.questions.length };
}

export const syllabusLinkFor = (deck: string) => {
  const s = syllabusByCode(deck);
  return s ? { href: `/syllabus/${s.slug}`, label: `${s.name} syllabus checklist` } : null;
};

// Each link goes to one collection. Business uses earlier paper codes for the new syllabus.
export function termPractice(t: KeyTerm) {
  const links = new Map<string, { href: string; label: string }>();
  for (const level of t.levels) {
    for (const code of level.codes.split(", ")) {
      const p = practiceFor(code, level.cards[0].topic);
      if (!p) continue;
      links.set(p.href, { href: p.href, label: `${p.name}: ${p.count} ${p.count === 1 ? "question" : "questions"} (${code})` });
    }
  }
  return [...links.values()];
}

export function termsOnTopic(href: string) {
  return KEY_TERMS.filter(t => termPractice(t).some(p => p.href === href));
}
