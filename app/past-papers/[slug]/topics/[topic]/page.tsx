import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PastPapersNav } from "@/components/past-papers/Bits";
import { TopicalList } from "@/components/past-papers/TopicalList";
import { PAPERS_UPDATED, PAST_PAPER_SYLLABI, pastPaperSyllabus } from "@/lib/past-papers";
import { formatDate } from "@/lib/time";
import { currentSyllabus, topicEntry, topicalFor } from "@/lib/topical";
import { resourcesFor } from "@/lib/syllabus";
import { breadcrumbLd } from "@/lib/seo";
import { allArticles } from "@/lib/blog";
import { topicArticles, topicDescription, topicIntro, topicTitle } from "@/lib/topic-seo";
import { paperNumberHref } from "@/lib/paper-number";
import reasonIndex from "@/public/mcq-reasons/index.json";

export const dynamicParams = false;
export function generateStaticParams() {
  return PAST_PAPER_SYLLABI.flatMap((s) =>
    topicalFor(s.code)
      .filter((e) => e.questions.length)
      .map((e) => ({ slug: s.slug, topic: e.slug })),
  );
}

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
  return { title: { absolute: title }, description, alternates: { canonical: url }, openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] } };
}

export default async function TopicPage({ params }: Props) {
  const x = await load(params);
  if (!x) notFound();
  const { s, e } = x;
  const all = topicalFor(s.code).filter((t) => t.questions.length);
  const i = all.findIndex((t) => t.slug === e.slug);
  const prev = all[i - 1] ?? null;
  const next = all[i + 1] ?? null;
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
  reading.push(...topicArticles(s, e, await allArticles(), reading.map((l) => l.href)));
  const intro = topicIntro(s, e, syl);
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
        <PastPapersNav className="w-fit max-w-full" />
        <div className="mt-8">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: `/past-papers/${s.slug}` }, { name: "Topical", href: base }, { name: e.sub.num }]} />
        </div>
        <p className="mt-5 text-sm font-semibold text-muted-foreground">
          {e.topic.num} {e.topic.name}
        </p>
        <h1 className="mt-1 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{e.sub.name}</h1>
        <p className="mt-3 text-base text-muted-foreground">
          <span className="tabular-nums">{questions.length}</span> questions · {hasMcq && hasWritten ? "multiple choice and written" : hasMcq ? "multiple choice" : "written"} · mark schemes included
        </p>
        <p className="mt-1 text-xs tabular-nums text-faint">
          Prepared by Hamza Teaches · Updated <time dateTime={PAPERS_UPDATED}>{formatDate(PAPERS_UPDATED)}</time>
        </p>

        <div className="mt-8">
          <TopicalList questions={questions} hasMcq={hasMcq} hasWritten={hasWritten} reasons={reasons} />
        </div>

        {reading.length > 0 && (
          <p className="mt-12 text-base text-muted-foreground">
            Read next:{" "}
            {reading.map((l, i) => (
              <span key={l.href}>
                {i > 0 && " · "}
                <Link prefetch={false} href={l.href} className="text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                  {l.label}
                </Link>
              </span>
            ))}
          </p>
        )}

        <nav aria-label="Other topics" className="mt-8 grid gap-3 sm:grid-cols-2">
          {prev ? (
            <Link prefetch={false} href={`${base}/${prev.slug}`} className="pc-surface pc-surface-link flex h-full flex-col rounded-tile px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <span className="block text-sm tabular-nums text-faint">← {prev.sub.num}</span>
              <span className="mt-0.5 block text-base font-semibold text-foreground">{prev.sub.name}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link prefetch={false} href={`${base}/${next.slug}`} className="pc-surface pc-surface-link flex h-full flex-col rounded-tile px-5 py-4 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <span className="block text-sm tabular-nums text-faint">{next.sub.num} →</span>
              <span className="mt-0.5 block text-base font-semibold text-foreground">{next.sub.name}</span>
            </Link>
          )}
        </nav>

        {intro.length > 0 && (
          <section aria-labelledby="about-q" className="mt-12 border-t border-hairline pt-6">
            <h2 id="about-q" className="text-sm font-semibold text-muted-foreground">About these questions</h2>
            <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">{intro.join(" ")}</p>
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

        <TrialBox
          from={`topical:${s.code}:${e.sub.num}`}
          subject={s.subject}
          level={s.trialLevel}
          title={`Stuck on ${e.sub.name.toLowerCase()}?`}
          body={`I take topics like this apart in class, one past paper question at a time, until they stop being scary. Start with one free lesson.`}
        />
      </div>
    </MarketingShell>
  );
}
