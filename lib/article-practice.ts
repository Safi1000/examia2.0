import type { Article } from "@/lib/blog";
import { PAST_PAPER_SYLLABI, paperNumbers, type PastPaperSyllabus } from "@/lib/past-papers";
import { hasTopical, topicalFor } from "@/lib/topical";
import { topicArticles } from "@/lib/topic-seo";
import { articlePaperNumbers } from "@/lib/paper-seo";
import { paperNumberHref } from "@/lib/paper-number";

/**
 * "Practise this": past paper links for an article, worked out from its
 * syllabus codes. The topic pages whose subtopic the article is about (the same
 * match the topic pages use to link back), the paper number page when the
 * article is about one paper, and the most repeated topics of its syllabus.
 *
 * Every article gets the block. Until 29 December 2026 it was held to articles from before
 * 21 November, which left 56 of 107 articles with no link to a topic page.
 */

const covers = (a: Article, s: PastPaperSyllabus) => new RegExp(`\\b${s.code}\\b`).test(a.code) || (!!s.next && new RegExp(`\\b${s.next.code}\\b`).test(a.code));

export function practiceLinks(a: Article): Array<{ href: string; label: string }> {
  const syllabi = PAST_PAPER_SYLLABI.filter((s) => covers(a, s));
  const topics = syllabi.flatMap((s) =>
    topicalFor(s.code)
      .filter((e) => e.questions.length > 0 && topicArticles(s, e, [a]).length > 0)
      .map((e) => ({ href: `/past-papers/${s.slug}/topics/${e.slug}`, label: `${e.sub.name}: ${s.code} past paper questions` })),
  );
  const numbers = syllabi.flatMap((s) =>
    articlePaperNumbers(a, s)
      .filter((n) => paperNumbers(s.code).some((p) => p.num === n))
      .map((n) => ({ href: paperNumberHref(s.slug, n), label: `Every ${s.code} Paper ${n}` })),
  );
  const repeated = syllabi.filter((s) => hasTopical(s.code)).map((s) => ({ href: `/past-papers/${s.slug}/most-repeated-topics`, label: `${s.code} most repeated topics` }));
  return [...topics.slice(0, 4), ...numbers.slice(0, 2), ...repeated.slice(0, 2)];
}
