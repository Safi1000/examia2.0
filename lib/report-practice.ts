/**
 * What a student can practise for a chapter, so a monthly report can name it:
 * Hamza's flashcards and number drills in the Hamza Teaches app.
 *
 * report-decks.json is a copy of the card counts per syllabus topic from the
 * app's decks (mobile-1.2/src/data/decks). Copied, not imported, because the
 * app is a separate project. Rebuild it after the decks change:
 *   python3 scripts/report-decks.py   (run from site/)
 * The drill list mirrors DRILLS in mobile-1.2/src/features/drills/generators.ts.
 */
import decks from "@/lib/report-decks.json";
import type { NoteLevel, NoteSubject } from "@/lib/notes-library";

const DECKS = decks as Record<string, Record<string, number>>;

/** Flashcards on a chapter: an exact topic number, else the topic it sits inside ("3.1.5" is in "3.1"). */
export function deckCards(subject: NoteSubject, level: NoteLevel, num: string): number {
  const deck = DECKS[`${subject}|${level}`];
  if (!deck) return 0;
  const parts = num.split(".");
  while (parts.length) {
    const n = deck[parts.join(".")];
    if (n) return n;
    parts.pop();
    if (parts.length < 2) break;
  }
  return 0;
}

type Tier = "ol" | "al";
interface Drill {
  name: string;
  subject: NoteSubject;
  tiers: Tier[];
  /** Words in a chapter or topic name that this drill practises. */
  fits: RegExp;
}

const BOTH: Tier[] = ["ol", "al"];
const AL: Tier[] = ["al"];
const RATIOS = /ratio|interpret|profitab|liquidity|performance|financial statements? analysis/i;

const DRILLS: Drill[] = [
  { name: "Percentage change", subject: "Economics", tiers: BOTH, fits: /inflation|index|growth|percentage/i },
  { name: "PED", subject: "Economics", tiers: BOTH, fits: /elastic/i },
  { name: "PES", subject: "Economics", tiers: BOTH, fits: /elastic/i },
  { name: "YED", subject: "Economics", tiers: AL, fits: /elastic/i },
  { name: "XED", subject: "Economics", tiers: AL, fits: /elastic/i },
  { name: "The multiplier", subject: "Economics", tiers: AL, fits: /multiplier|national income|circular flow|aggregate|keynes/i },
  { name: "Real and nominal", subject: "Economics", tiers: AL, fits: /inflation|real|national income|gdp|price index/i },
  { name: "Gross profit margin", subject: "Business", tiers: BOTH, fits: RATIOS },
  { name: "Current ratio", subject: "Business", tiers: BOTH, fits: RATIOS },
  { name: "Acid test ratio", subject: "Business", tiers: BOTH, fits: RATIOS },
  { name: "Break even output", subject: "Business", tiers: BOTH, fits: /break.?even|contribution|costs?\b|margin of safety/i },
  { name: "Margin of safety", subject: "Business", tiers: BOTH, fits: /break.?even|margin of safety/i },
  { name: "Mark up", subject: "Business", tiers: BOTH, fits: /pric/i },
  { name: "Payback period", subject: "Business", tiers: AL, fits: /investment appraisal|payback/i },
  { name: "ARR", subject: "Business", tiers: AL, fits: /investment appraisal|rate of return/i },
  { name: "PED", subject: "Business", tiers: AL, fits: /elastic|pric/i },
  { name: "Gross profit margin", subject: "Accounting", tiers: BOTH, fits: RATIOS },
  { name: "Current ratio", subject: "Accounting", tiers: BOTH, fits: RATIOS },
  { name: "Liquid (acid test) ratio", subject: "Accounting", tiers: BOTH, fits: RATIOS },
  { name: "Rate of inventory turnover", subject: "Accounting", tiers: BOTH, fits: RATIOS },
  { name: "Mark up", subject: "Accounting", tiers: BOTH, fits: /mark.?up|incomplete records|inventory valuation/i },
  { name: "Straight line depreciation", subject: "Accounting", tiers: BOTH, fits: /depreciat|non.?current asset/i },
  { name: "Reducing balance depreciation", subject: "Accounting", tiers: BOTH, fits: /depreciat|non.?current asset/i },
  { name: "Sharing profit", subject: "Accounting", tiers: BOTH, fits: /partnership/i },
];

/** Up to two number drills in the app that practise this chapter or topic. */
export function drillsFor(subject: NoteSubject, level: NoteLevel, ...names: string[]): string[] {
  const tier: Tier = level === "IGCSE and O Level" ? "ol" : "al";
  const text = names.filter(Boolean).join(" ");
  return DRILLS.filter((d) => d.subject === subject && d.tiers.includes(tier) && d.fits.test(text))
    .map((d) => d.name)
    .slice(0, 2);
}
