/**
 * The typed wording of a multiple choice question, from lib/past-paper-mcq.json
 * (made by scripts/build-mcq-data.mjs). Server only: the file is large. Kept
 * apart from lib/topic-page.ts so an API route can use it without that file's
 * other data.
 */
import typed from "@/lib/past-paper-mcq.json";
import type { QuestionText } from "@/lib/topical";

/** [page, top, bottom, left, right, form, cover, stem, options]. Form 1 is typed, 2 stays a picture. */
const Q = (typed as unknown as { q: Record<string, unknown[][]> }).q;

/** The wording of a multiple choice question, or undefined when it was not safe to type. Never guessed. */
export function typedFor(id: string): QuestionText | undefined {
  const [paper, n] = id.split("#");
  const e = Q[paper]?.[Number(n) - 1];
  if (!e || e[5] !== 1) return undefined;
  const [stem, options] = [e[7], e[8]];
  if (typeof stem !== "string" || !stem || !Array.isArray(options) || options.length !== 4 || !options.every((o) => typeof o === "string" && o)) return undefined;
  return { stem, options };
}
