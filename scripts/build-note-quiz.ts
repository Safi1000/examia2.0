/**
 * Quick check after a note: one small file per chapter of every notes book,
 * made from Hamza's own flashcards (mobile-1.2/src/data/decks, already checked).
 *
 *   npx tsx scripts/build-note-quiz.ts
 *
 * Writes public/quiz/<book key>/<slot>.json, where slot is the chapter number
 * ("2.6", "3.1.2") or "U3" for a whole-unit note. A chapter the deck has no
 * topic for uses the topic it sits inside ("3.1.2" uses "3.1"); a unit uses
 * every topic in it. Run again after the decks change.
 */
import fs from "node:fs";
import path from "node:path";
import { NOTE_BOOKS } from "@/lib/notes-catalog";

type Card = { id: string; q: string; a: string; tip?: string };
type Deck = { topics: Record<string, Card[]> };

const DECKS = path.join(process.cwd(), "..", "mobile-1.2", "src", "data", "decks");
const OUT = path.join(process.cwd(), "public", "quiz");
const CODE: Record<string, string> = {
  "IGCSE and O Level|Accounting": "0452",
  "IGCSE and O Level|Business": "0264",
  "IGCSE and O Level|Economics": "0455",
  "AS|Accounting": "9706",
  "A2|Accounting": "9706",
  "AS|Business": "9609",
  "A2|Business": "9609",
  "AS|Economics": "9708",
  "A2|Economics": "9708",
};

function topicFor(deck: Deck, num: string): string | null {
  const parts = num.split(".");
  while (parts.length) {
    const k = parts.join(".");
    if (deck.topics[k]?.length) return k;
    parts.pop();
  }
  return null;
}
const slim = (c: Card) => ({ q: c.q.trim(), a: c.a.trim(), ...(c.tip ? { t: c.tip.trim() } : {}) });

fs.rmSync(OUT, { recursive: true, force: true });
let files = 0;
const missing: string[] = [];
for (const book of NOTE_BOOKS) {
  const code = CODE[`${book.level}|${book.subject}`];
  if (!code) continue;
  const deck = JSON.parse(fs.readFileSync(path.join(DECKS, `${code}.json`), "utf8")) as Deck;
  const dir = path.join(OUT, book.key);
  fs.mkdirSync(dir, { recursive: true });
  const write = (slot: string, cards: Card[], pool: Card[]) => {
    if (cards.length < 3) return void missing.push(`${book.key} ${slot}`);
    // Wrong answers come from the same topic; a small topic borrows from its unit.
    const extra = cards.length < 8 ? pool.filter((c) => !cards.includes(c)).slice(0, 24).map((c) => c.a.trim()) : [];
    fs.writeFileSync(path.join(dir, `${slot}.json`), JSON.stringify({ cards: cards.map(slim), extra }));
    files++;
  };
  for (const u of book.units) {
    const unitTopics = [...new Set(u.chapters.map(([n]) => topicFor(deck, n)).filter((k): k is string => !!k))];
    const unitCards = unitTopics.flatMap((k) => deck.topics[k]);
    for (const [num] of u.chapters) {
      const k = topicFor(deck, num);
      write(num, k ? deck.topics[k] : [], unitCards);
    }
    write(`U${u.num}`, unitCards, unitCards);
  }
}
console.log(`${files} quiz files written to public/quiz.${missing.length ? ` No cards for: ${missing.join(", ")}` : ""}`);
