/**
 * The one next step under an article. In order: the hand map below, the next topic of the
 * same syllabus that has an article, the paper the article is about, the topic's own past paper
 * questions, then the first practice page. Server only.
 */
import { allArticles, type Article } from "@/lib/blog";
import { articleH1, articleTopic } from "@/lib/article-h1";
import { practiceLinks } from "@/lib/article-practice";
import { paperNumbers, syllabusByPaperCode } from "@/lib/past-papers";
import { articlePaperNumbers } from "@/lib/paper-seo";
import { paperNumberHref } from "@/lib/paper-number";
import { topicArticles } from "@/lib/topic-seo";
import { topicalFor } from "@/lib/topical";

export interface NextStep {
  href: string;
  title: string;
  /** One line under it: where it sits and how long it takes. */
  note?: string;
}

/** Article to its next page: another article's slug, or a page with its own words. */
const HAND: Record<string, string | NextStep> = {
  "igcse-o-level-accounting-formats": { href: "/past-papers/igcse-accounting-0452/topics/5-1-sole-traders", title: "Real questions on these statements" },
  "o-level-accounting-7707-syllabus-2027": { href: "/syllabus/o-level-accounting-7707", title: "Tick off the 7707 syllabus" },
  "o-level-economics-2281-syllabus-2027-changes": { href: "/syllabus/o-level-economics-2281", title: "Tick off the 2281 syllabus" },
  "how-to-answer-igcse-o-level-economics-questions": { href: "/past-papers/igcse-economics-0455/paper-2", title: "Every 0455 Paper 2", note: "Real papers with mark schemes." },
  "2281-0455-specimen-paper-2027": "how-to-answer-igcse-o-level-economics-questions",
  "7707-0452-specimen-paper-2027": "igcse-o-level-accounting-paper-2-tips-0452-7707",
  "0264-7081-business-specimen-paper-2027": "igcse-o-level-business-paper-1-tips-0264-7081",
  "igcse-business-0264-o-level-7081-changes-2027-parents": "0264-7081-business-specimen-paper-2027",
  "igcse-business-0450-past-papers-for-0264": { href: "/past-papers/igcse-business-studies-0450/topics", title: "0450 questions by topic" },
  "igcse-o-level-business-application-marks": { href: "/past-papers/igcse-business-studies-0450/paper-1", title: "Every 0450 Paper 1", note: "Real papers with mark schemes." },
  "how-to-get-a-star-igcse-o-level-accounting": "igcse-o-level-accounting-paper-2-tips-0452-7707",
  "how-to-get-a-star-igcse-o-level-economics-0455-2281": "how-to-answer-igcse-o-level-economics-questions",
  "igcse-o-level-accounting-interpreting-ratios-0452-7707": "igcse-o-level-accounting-ratios-formulas",
  "igcse-o-level-accounting-theory-questions": "igcse-o-level-accounting-paper-2-tips-0452-7707",
  "igcse-o-level-accounting-ethics-technology-sustainability-0452-7707": "igcse-o-level-accounting-theory-questions",
  "a-level-accounting-9706-syllabus-2027-changes": "a-level-accounting-9706-paper-3-tips",
  "a-level-accounting-9706-from-zero-what-to-learn-first": "a-level-accounting-depreciation-questions",
  "retaking-a-level-accounting-9706-what-carries-forward": "a-level-accounting-9706-paper-3-tips",
  "o-level-to-a-level-accounting-business-economics": "a-level-accounting-9706-from-zero-what-to-learn-first",
  "a-level-a-star-marks-9706-9708-9609": { href: "/tools/grade-predictor", title: "Work out your grade" },
  "cambridge-remark-review-of-marking-is-it-worth-it": { href: "/grade-thresholds", title: "How close were you? Grade thresholds" },
  "igcse-vs-o-level-difference": { href: "/past-papers", title: "Past papers for both" },
};

/** The order the syllabuses are tried in: an article on 0452 and 7707 stands in the 0452 list. */
const CODES = ["0452", "0455", "0450", "9706", "9708", "9609"];

interface Stop {
  a: Article;
  code: string;
  num: string;
  /** The topic page with its past paper questions. */
  questions: string;
}
const byNumber = (x: string, y: string) => x.localeCompare(y, "en", { numeric: true });

const bare = (t: string) => t.toLowerCase().replace(/^the /, "");

/**
 * Every topic article in syllabus order, one list per syllabus, each article once: at the subtopic
 * that carries its own name ("Marketing mix"), else at its lowest number.
 */
function topicPath(all: Article[]): Stop[] {
  const placed = new Map<string, Stop>();
  for (const code of CODES) {
    const s = syllabusByPaperCode(code);
    if (!s) continue;
    const entries = topicalFor(code);
    for (const a of all) {
      if (placed.has(a.slug)) continue;
      const mine = entries.filter((e) => topicArticles(s, e, [a]).length > 0).sort((x, y) => byNumber(x.sub.num, y.sub.num));
      const e = mine.find((x) => bare(x.sub.name) === bare(articleTopic(a))) ?? mine[0];
      if (e) placed.set(a.slug, { a, code, num: e.sub.num, questions: `/past-papers/${s.slug}/topics/${e.slug}` });
    }
  }
  return [...placed.values()].sort((x, y) => CODES.indexOf(x.code) - CODES.indexOf(y.code) || byNumber(x.num, y.num) || (x.a.slug < y.a.slug ? -1 : 1));
}
let path: Promise<Stop[]> | null = null;
const cachedPath = () => (path ??= allArticles().then(topicPath));

const read = (a: Article) => `${a.minutes} min read.`;

export async function nextStep(a: Article): Promise<NextStep> {
  const all = await allArticles();
  // A renamed article must not leave a dead next step: stop the build and say which.
  for (const [from, to] of Object.entries(HAND))
    for (const slug of typeof to === "string" ? [from, to] : [from])
      if (!all.some((x) => x.slug === slug)) throw new Error(`lib/article-next.ts: no article called ${slug}`);

  const hand = HAND[a.slug];
  if (typeof hand === "string") {
    const to = all.find((x) => x.slug === hand)!;
    return { href: `/blog/${to.slug}`, title: articleH1(to), note: read(to) };
  }
  if (hand) return hand;

  const stops = await cachedPath();
  const at = stops.findIndex((x) => x.a.slug === a.slug);
  const here = stops[at];
  // Same syllabus and same level: an AS student is not sent on to an A2 topic.
  const after = here && stops.slice(at + 1).find((x) => x.code === here.code && x.a.level === a.level);
  if (after) return { href: `/blog/${after.a.slug}`, title: articleTopic(after.a), note: `${after.num} in the syllabus. ${read(after.a)}` };

  for (const s of CODES.flatMap((c) => syllabusByPaperCode(c) ?? [])) {
    const n = articlePaperNumbers(a, s).find((x) => paperNumbers(s.code).some((p) => p.num === x));
    if (n) return { href: paperNumberHref(s.slug, n), title: `Every ${s.code} Paper ${n}`, note: "Real papers with mark schemes." };
  }
  // The last topic of its list: that topic's own questions.
  if (here) return { href: here.questions, title: `${here.code} past paper questions on this topic`, note: "Real questions with answers." };
  const [practice] = practiceLinks(a);
  return practice ? { href: practice.href, title: practice.label } : { href: "/past-papers", title: "Past papers", note: "Real papers with mark schemes." };
}
