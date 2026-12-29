import { termsOnTopic } from "@/lib/key-terms";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, QuietClassLine } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { TopicTen } from "@/components/past-papers/TopicTen";
import { PAPERS_UPDATED, PAST_PAPER_SYLLABI, pastPaperSyllabus } from "@/lib/past-papers";
import { formatDate } from "@/lib/time";
import { currentSyllabus, topicEntry, topicalFor } from "@/lib/topical";
import { resourcesFor } from "@/lib/syllabus";
import { breadcrumbLd } from "@/lib/seo";
import { allArticles } from "@/lib/blog";
import { lowerName, topicArticles, topicDescription, topicIntro, topicTitle } from "@/lib/topic-seo";
import { forPage } from "@/lib/topic-page";
import { topicRules } from "@/lib/topic-rules";
import { paperNumberHref } from "@/lib/paper-number";
import { searchRobots, topicInSearch } from "@/lib/search-visible";
import { TOPIC_INSIGHTS_ADDED, topicMistakes } from "@/lib/topic-insights";
import reasonIndex from "@/public/mcq-reasons/index.json";
import { mixedUpForTopic } from "@/lib/mixed-up";

export const dynamicParams = false;
export function generateStaticParams() {
  return PAST_PAPER_SYLLABI.flatMap((s) =>
    topicalFor(s.code)
      .filter((e) => e.questions.length)
      .map((e) => ({ slug: s.slug, topic: e.slug })),
  );
}

const chapterLink =
  "inline-flex min-h-11 items-center text-base text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** The IGCSE and O Level pairs that share their topics. */
const TWINS: Record<string, string> = { "7707": "0452", "0452": "7707", "2281": "0455", "0455": "2281", "7115": "0450", "0450": "7115" };

type Props = { params: Promise<{ slug: string; topic: string }> };

async function load(params: Props["params"]) {
  const { slug, topic } = await params;
  const s = pastPaperSyllabus(slug);
  const e = s ? topicEntry(s.code, topic) : null;
  return s && e ? { s, e } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const x = await load(params);
  if (!x) return {};
  const { s, e } = x;
  const all = topicalFor(s.code).filter((t) => t.questions.length);
  // Count first: "Incomplete Records: 42 Past Paper Questions (7707)". The count is what this page lists.
  const title = topicTitle(s, e, all);
  const description = topicDescription(s, e, all);
  const url = `/past-papers/${s.slug}/topics/${e.slug}`;
  return { title: { absolute: title }, description, ...searchRobots(topicInSearch(e)), alternates: { canonical: url }, openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] } };
}

export default async function TopicPage({ params }: Props) {
  const x = await load(params);
  if (!x) notFound();
  const { s, e } = x;
  const all = topicalFor(s.code).filter((t) => t.questions.length);
  const i = all.findIndex((t) => t.slug === e.slug);
  const prev = all[i - 1] ?? null;
  const next = all[i + 1] ?? null;
  // The rest of the chapter (the two neighbours have their own buttons), then the same topic in the
  // sister syllabus (IGCSE 0452 and O Level 7707 share their topics).
  const chapter = all.filter((t) => t.topic.num === e.topic.num && t.slug !== e.slug && t !== prev && t !== next && topicInSearch(t));
  const twin = PAST_PAPER_SYLLABI.find((x) => x.code === TWINS[s.code]);
  const twinTopic = twin ? topicalFor(twin.code).find((t) => t.slug === e.slug && topicInSearch(t)) : undefined;
  const hasMcq = e.questions.some((q) => q.kind === "mcq");
  const hasWritten = e.questions.some((q) => q.kind === "written");
  // Newest first; multiple choice before written within a series, so a student checks the idea before writing.
  const questions = e.questions.toSorted((a, b) => b.y - a.y || a.s.localeCompare(b.s) || (a.kind === b.kind ? a.c.localeCompare(b.c) || a.n - b.n : a.kind === "mcq" ? -1 : 1));
  const base = `/past-papers/${s.slug}/topics`;
  // The file with a reason for each multiple choice answer, for the subjects that have them.
  const reasons = (reasonIndex as Record<string, Array<{ file: string; all: string }>>)[s.code]?.find((t) => t.all === `${base}/${e.slug}`)?.file;
  const syl = currentSyllabus(s);
  const reading = [
    ...resourcesFor(`${e.topic.name} ${e.sub.name} ${e.sub.parts.map((p) => p.name).join(" ")}`),
    ...(syl ? [{ href: `/syllabus/${syl.slug}#s-${e.sub.num}`, label: "What the syllabus says" }] : []),
  ];
  // Up to two blog articles on this topic for this syllabus, skipping any already linked above.
  const articles = topicArticles(s, e, await allArticles(), reading.map((l) => l.href));
  // Three short rules to know first, then the lesson itself: the first article moves up beside them.
  const rules = topicRules(s.code, e.slug, reasons);
  const lesson = rules.length ? articles.shift() : undefined;
  reading.push(...articles);
  const intro = topicIntro(s, e, syl);
  const terms = termsOnTopic(`${base}/${e.slug}`);
  const mistakes = topicMistakes(s.code, e.slug);
  const mixed = mixedUpForTopic(s.code, e.slug);
  const updated = mistakes.length ? TOPIC_INSIGHTS_ADDED : PAPERS_UPDATED;
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Past papers", path: "/past-papers" },
          { name: s.name, path: `/past-papers/${s.slug}` },
          { name: "Topical", path: base },
          { name: e.sub.name, path: `${base}/${e.slug}` },
        ])}
      />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop code={s.code} place="topics" />
        <div>
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: `/past-papers/${s.slug}` }, { name: "Topical", href: base }, { name: e.sub.num }]} />
        </div>
        <p className="mt-5 text-sm font-semibold text-muted-foreground">
          {e.topic.num} {e.topic.name}
        </p>
        <h1 className="mt-1 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{e.sub.name}</h1>
        <p className="mt-3 text-base text-muted-foreground">
          <span className="tabular-nums">{questions.length}</span> {questions.length === 1 ? "question" : "questions"}, {hasMcq && hasWritten ? "multiple choice and written" : hasMcq ? "multiple choice" : "written"}, with mark schemes
        </p>
        <p className="mt-1 text-xs tabular-nums text-faint">
          Prepared by Hamza Teaches. Updated <time dateTime={updated}>{formatDate(updated)}</time>
        </p>

        {terms.length > 0 && (
          <nav aria-label="Key terms for this topic" className="mt-4 max-w-[64ch] text-sm text-body">
            <span className="mr-3 font-semibold">Key terms</span>
            {terms.map(t => <Link key={t.slug} prefetch={false} className="mr-4 inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-gold" href={`/key-terms/${t.slug}`}>{t.term}</Link>)}
          </nav>
        )}
        <TopicTen
          questions={forPage(questions, s.code, e.sub.num, reasons)}
          hasMcq={hasMcq}
          hasWritten={hasWritten}
          reasons={reasons}
          topic={e.sub.name}
          topicInText={lowerName(e.sub.name)}
          syllabus={s.code}
          syllabusName={s.short}
          nextTopic={next ? { href: `${base}/${next.slug}`, name: next.sub.name } : undefined}
        >
          {rules.length > 0 && (
            <section aria-labelledby="first-h" className="mt-10 max-w-[64ch]">
              <h2 id="first-h" className="text-lg font-semibold text-foreground">
                Know these first
              </h2>
              <ul className="mt-3 space-y-2.5">
                {rules.map((r) => (
                  <li key={r} className="flex gap-3 text-base leading-relaxed text-body">
                    <svg aria-hidden viewBox="0 0 20 20" className="mt-1 h-[18px] w-[18px] shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m4.5 10.5 3.6 3.6 7.4-8.2" />
                    </svg>
                    {r}
                  </li>
                ))}
              </ul>
              {lesson && (
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                  Learn it properly first:{" "}
                  <Link prefetch={false} href={lesson.href} className="text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                    {lesson.label}
                  </Link>
                </p>
              )}
            </section>
          )}

          {mistakes.length > 0 && (
            <details className="group mt-6 max-w-[64ch]" open={!rules.length}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                What examiners say goes wrong here
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-faint transition-transform duration-150 group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m8 5 5 5-5 5" />
                </svg>
              </summary>
              <ul className="mt-2 space-y-4 pb-2">
                {mistakes.map((m) => (
                  <li key={m.href + m.text} className="text-base leading-relaxed text-muted-foreground">
                    {m.text}{" "}
                    <Link prefetch={false} href={m.href} className="whitespace-nowrap text-sm text-faint underline decoration-hairline-strong underline-offset-4 hover:text-foreground">
                      {m.source}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {mixed.map((m) => (
            <p key={m.href} className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground">
              <Link prefetch={false} href={m.href} className="inline-flex min-h-11 items-center text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                {m.line}
              </Link>
            </p>
          ))}
        </TopicTen>

        {reading.length > 0 && (
          <nav aria-labelledby="read-h" className="mt-12">
            <h2 id="read-h" className="text-lg font-semibold text-foreground">
              Read next
            </h2>
            <ul className="mt-2">
              {reading.map((l) => (
                <li key={l.href}>
                  <Link prefetch={false} href={l.href} className={chapterLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <nav aria-label="Other topics" className="mt-8 grid gap-3 sm:grid-cols-2">
          {prev ? (
            <Link prefetch={false} href={`${base}/${prev.slug}`} className="pc-surface pc-surface-link flex h-full flex-col rounded-tile px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <span className="block text-sm tabular-nums text-faint">Before this: {prev.sub.num}</span>
              <span className="mt-0.5 block text-base font-semibold text-foreground">{prev.sub.name}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link prefetch={false} href={`${base}/${next.slug}`} className="pc-surface pc-surface-link flex h-full flex-col rounded-tile px-5 py-4 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <span className="block text-sm tabular-nums text-faint">After this: {next.sub.num}</span>
              <span className="mt-0.5 block text-base font-semibold text-foreground">{next.sub.name}</span>
            </Link>
          )}
        </nav>

        {(chapter.length > 0 || (twin && twinTopic)) && (
          <nav aria-labelledby="chapter-h" className="mt-12">
            <h2 id="chapter-h" className="text-lg font-semibold text-foreground">
              More questions from {e.topic.name.charAt(0).toLowerCase() + e.topic.name.slice(1)}
            </h2>
            <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
              {chapter.map((t) => (
                <li key={t.slug}>
                  <Link prefetch={false} href={`${base}/${t.slug}`} className={chapterLink}>
                    {t.sub.name}
                  </Link>
                </li>
              ))}
              {twin && twinTopic && (
                <li>
                  <Link prefetch={false} href={`/past-papers/${twin.slug}/topics/${twinTopic.slug}`} className={chapterLink}>
                    {e.sub.name} in {twin.name}
                  </Link>
                </li>
              )}
            </ul>
          </nav>
        )}

        {intro.length > 0 && (
          <section aria-labelledby="about-q" className="mt-12 border-t border-hairline pt-6">
            <h2 id="about-q" className="text-sm font-semibold text-muted-foreground">About these questions</h2>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">{intro.join(" ")}</p>
            <p className="mt-3 max-w-[64ch] text-sm leading-relaxed text-faint">
              Questions and mark schemes © Cambridge University Press &amp; Assessment. The sorting and the notes are mine.
            </p>
          </section>
        )}

        <RelatedLinks
          max={10}
          links={[
            ...syllabusLinks(s.code, ["checklist"]).slice(0, 2),
            { href: `/past-papers/${s.slug}/most-repeated-topics`, label: `${s.code} most repeated topics` },
            // The paper number pages this topic's questions come from.
            ...[...new Set(e.questions.map((q) => q.num))].sort().map((n) => ({ href: paperNumberHref(s.slug, n), label: `Every ${s.code} Paper ${n}, with grade marks by year` })),
            ...syllabusLinks(s.code, ["checklist"]).slice(2),
          ].filter((l) => !reading.some((r) => r.href === l.href))}
        />

        <QuietClassLine subject={s.subject} level={s.level} />
      </div>
    </MarketingShell>
  );
}
