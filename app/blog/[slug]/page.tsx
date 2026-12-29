import fs from "node:fs";
import path from "node:path";
import type { ComponentPropsWithoutRef } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleHeader } from "@/components/blog/ArticleHeader";
import { ArticleToc } from "@/components/blog/ArticleToc";
import { ArticleFeedback } from "@/components/blog/ArticleFeedback";
import { AuthorBio } from "@/components/blog/AuthorBio";
import { headingId, headingsFromSource, textOf } from "@/components/blog/headings";
import { notFound } from "next/navigation";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { SYLLABI } from "@/lib/syllabus";
import { JsonLd } from "@/components/JsonLd";
import { waTextLink } from "@/lib/landing";
import { AskLine } from "@/components/blog/ArticleCta";
import { MoreOnThis } from "@/components/blog/MoreOnThis";
import { NextStep } from "@/components/blog/NextStep";
import { TryOne } from "@/components/blog/TryOne";
import { ArticleH2 } from "@/mdx-components";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { allArticles, articleSlugs, getArticle, relatedArticles } from "@/lib/blog";
import { nextStep } from "@/lib/article-next";
import { practiceLinks } from "@/lib/article-practice";
import { articleQuestions, questionPlace } from "@/lib/article-question";
import { absolute, articleLd, breadcrumbLd, fitTitle } from "@/lib/seo";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import { EXAMINER_REPORTS, reportHref, reportMonthLabel } from "@/lib/examiner-reports";
import { SUBJECT_PAGES, tuitionPath } from "@/lib/subjects";

export const dynamicParams = false;

export function generateStaticParams() {
  return articleSlugs().map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getArticle((await params).slug);
  if (!a) return {};
  const url = `/blog/${a.slug}`;
  return {
    title: fitTitle(a.seoTitle ?? a.title),
    description: a.description,
    alternates: { canonical: url },
    openGraph: {
      title: a.title,
      description: a.description,
      url,
      type: "article",
      publishedTime: a.date,
      modifiedTime: a.updated ?? a.date,
    },
    twitter: { card: "summary_large_image", title: a.title, description: a.description },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const a = await getArticle(slug);
  if (!a) notFound();

  const { default: Post } = await import(`@/content/blog/${slug}.mdx`);
  // Short topic for the WhatsApp message: the title before any bracket or colon.
  const topic = a.title.split(/[(:]/)[0].trim().toLowerCase();
  const tuition = SUBJECT_PAGES.find((p) => p.subject === a.subject);
  const headings = headingsFromSource(fs.readFileSync(path.join(process.cwd(), "content", "blog", `${slug}.mdx`), "utf8"));
  // A real exam question on the article's topic, set above one of its headings. None: nothing shows.
  const questions = articleQuestions(a);
  const place = questions ? questionPlace(slug, headings) : null;
  const post = {
    h2: (p: ComponentPropsWithoutRef<"h2">) => (
      <>
        {questions && place === headingId(textOf(p.children)) && <TryOne slug={slug} questions={questions} />}
        <ArticleH2 {...p} />
      </>
    ),
    BookingBox: () => (place ? null : <AskLine slug={slug} topic={topic} />),
  };
  const step = await nextStep(a);

  // Three more reads, shared out so every article is linked from others (see relatedArticles).
  const related = relatedArticles(a, await allArticles());
  // Free resources for this article: its calculator (by topic) and past papers for its codes.
  const toolFor: Array<[RegExp, string, string]> = [
    [/depreciation/, "/tools/depreciation-calculator", "Depreciation calculator"],
    [/investment-appraisal/, "/tools/investment-appraisal-calculator", "Investment appraisal calculator"],
    [/elasticity/, "/tools/elasticity-calculator", "Elasticity calculator"],
    [/break-even/, "/tools/break-even-calculator", "Break even calculator"],
    [/accounting-formats|trial-balance|ratio/, "/tools/ratio-calculator", "Accounting ratio calculator"],
    [/grade-thresholds|a-star|marks/, "/tools/grade-predictor", "Grade predictor"],
  ];
  const resources: Array<{ href: string; label: string }> = [
    ...toolFor.filter(([re]) => re.test(slug)).map(([, href, label]) => ({ href, label })),
    ...PAST_PAPER_SYLLABI.filter((p) => a.code.includes(p.code) || (p.next && a.code.includes(p.next.code))).flatMap((p) => [
      { href: `/past-papers/${p.slug}/topics`, label: `${p.name} questions by topic` },
      { href: `/past-papers/${p.slug}`, label: `${p.name} past papers` },
    ]),
    // The checklist for the article's first syllabus: what the syllabus asks, point by point.
    ...SYLLABI.filter((x) => a.code.includes(x.code)).slice(0, 1).map((x) => ({ href: `/syllabus/${x.slug}`, label: `${x.name} syllabus checklist` })),
    // Marks needed for each grade, for the article's first syllabus that has a thresholds page.
    ...THRESHOLD_PAGES.filter((t) => a.code.includes(t.code)).slice(0, 1).map((t) => ({ href: `/grade-thresholds/${t.slug}`, label: `${t.name} grade thresholds` })),
    { href: "/tools/exam-countdown", label: "Exam countdown" },
  ];
  // The newest examiner report across the article's syllabuses (old code for 0264 and 7081); the list is newest first.
  const reportCodes = PAST_PAPER_SYLLABI.filter((p) => a.code.includes(p.code) || (p.next && a.code.includes(p.next.code))).map((p) => p.code);
  const report = EXAMINER_REPORTS.find((r) => reportCodes.includes(r.code));
  if (report) resources.splice(Math.min(3, resources.length), 0, { href: reportHref(report), label: `${report.code} examiner report, ${reportMonthLabel(report.series)}` });
  resources.splice(7);
  // Past paper practice for this article's topic and paper (see lib/article-practice.ts).
  const practice = practiceLinks(a).filter((l) => !resources.some((r) => r.href === l.href));

  return (
    <MarketingShell>
      <JsonLd
        data={articleLd({
          path: `/blog/${slug}`,
          headline: a.title,
          description: a.description,
          datePublished: a.date,
          dateModified: a.updated,
          image: absolute(`/blog/${slug}/opengraph-image`),
          section: a.type,
          about: [a.subject, a.level, a.code],
        })}
      />
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "The Exam Room", path: "/blog" },
          { name: a.title, path: `/blog/${slug}` },
        ])}
      />

      <article className="pb-20 pt-8 md:pb-28 md:pt-20">
        <div className="mx-auto max-w-[38rem] px-5 md:max-w-[40rem]">
          <nav aria-label="Breadcrumb" className="text-sm text-faint">
            <Link href="/" className="transition-colors duration-200 hover:text-ink">Home</Link>
            <span aria-hidden className="mx-2">/</span>
            <Link href="/blog" className="transition-colors duration-200 hover:text-ink">The Exam Room</Link>
          </nav>

          <ArticleHeader a={a} />

          <ArticleToc slug={slug} headings={headings} minutes={a.minutes} />

          <div id="article-body" className="pb-2">
            <Post components={post} />
          </div>

          <NextStep step={step} />

          <ArticleFeedback
            slug={slug}
            askHref={waTextLink(`Hi, I read your article on ${topic}. I have a question.`)}
            shareHref={`https://wa.me/?text=${encodeURIComponent(`${a.title} ${absolute(`/blog/${slug}`)}`)}`}
          />

          <AuthorBio subject={a.subject} level={a.level} />

          <MoreOnThis
            groups={[
              { title: "Practise this", links: practice },
              { title: "Free for this topic", links: resources },
              { title: `More on ${a.subject}`, links: related.map((r) => ({ href: `/blog/${r.slug}`, label: r.title })) },
              {
                title: "My classes",
                links: [
                  ...(tuition ? [{ href: tuitionPath(tuition.slug), label: `${a.subject} classes` }] : []),
                  { href: "/online-classes", label: "Online classes" },
                  { href: "/online-classes/gulf", label: "Classes for students in the Gulf" },
                ],
              },
            ]}
          />
        </div>
      </article>
    </MarketingShell>
  );
}
