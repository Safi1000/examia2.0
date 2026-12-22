/**
 * Finds the syllabus topic a question part tests from its wording, using
 * lib/topic-words.json (made by scripts/build-topic-words.mjs from every tagged
 * past paper and the syllabus documents). Server only: the file is large.
 * It answers "sure" or not, so an unsure topic is shown to be checked, never
 * filed as fact.
 */
export type TopicWords = Record<string, Record<string, Record<string, number>>>;

const STOP = new Set("the a an of to and in for is on by with that this from as are be it its at or which what one two using use your you was were has have not explain state calculate prepare following marks year business identify discuss analyse evaluate whether define describe consider assess your answer justify reason table fig source read insert".split(" "));

/** Words and word pairs, plural endings dropped. */
export function terms(s: string): string[] {
  const w = (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((x) => !STOP.has(x)).map((x) => x.replace(/ies$/, "y").replace(/([^s])s$/, "$1"));
  return [...w, ...w.slice(1).map((x, i) => `${w[i]}_${x}`)];
}

/** The best topic for these words among `among` (all of the family when empty). */
export function matchTopic(family: TopicWords[string] | undefined, words: string, among: string[] = []): { num: string; sure: boolean } | null {
  if (!family) return null;
  const mine = [...new Set(terms(words))];
  const scores = Object.entries(family)
    .filter(([num]) => !among.length || among.includes(num))
    .map(([num, t]) => ({ num, s: mine.reduce((a, w) => a + (t[w] ?? 0), 0) / Math.sqrt(mine.length || 1) }))
    .sort((a, b) => b.s - a.s);
  const [a, b] = scores;
  if (!a || a.s <= 0) return null;
  return { num: a.num, sure: a.s > SURE.least && a.s > (b?.s ?? 0) * SURE.lead };
}
/** Set by scripts/build-topic-words.mjs --test, on papers the matcher had not seen. */
export const SURE = { least: 0.12, lead: 2 };
