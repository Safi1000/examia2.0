import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { LevelPractice } from "@/components/tools/TopicPractice";
import { allArticles } from "@/lib/blog";
import { MCQ_SYLLABUSES, liveSyllabuses, syllabusName } from "@/lib/mcq-papers";
import type { TopicSet } from "@/lib/mcq-practice";
import { paperNumberHref } from "@/lib/paper-number";
import { papersFor, syllabusByPaperCode } from "@/lib/past-papers";
import { breadcrumbLd } from "@/lib/seo";
import topicIndex from "@/public/mcq-reasons/index.json";
import "@/components/landing/public-calm.css";

/**
 * The past paper multiple-choice checker. Accounting and Economics are
 * practised here one topic at a time, with the reason for the answer (one
 * small file per topic, made by scripts/build-mcq-reasons.mjs). Whole papers
 * are timed and marked on the past paper pages, so every multiple choice
 * paper Hamza teaches links there. The page stays out of search until
 * lib/mcq-papers.ts has a paper.
 */
const title = "Past Paper MCQ Checker: Accounting and Economics Paper 1";
const description =
  "Do a real Cambridge Paper 1 past paper under exam timing, shade your answers, and get it marked instantly, with a topic breakdown. IGCSE, O Level, AS and A Level.";

export const metadata: Metadata = {
  title: `${title} | Hamza Teaches`,
  description,
  alternates: { canonical: "/tools/past-paper-mcq" },
  robots: liveSyllabuses().length ? undefined : { index: false },
  openGraph: { title, description, url: "/tools/past-paper-mcq", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const TOPICS: Record<string, TopicSet[]> = topicIndex;
const ACCOUNTING = [
  { label: "IGCSE 0452", syllabus: "igcse-accounting-0452", topics: TOPICS["0452"] },
  { label: "O Level 7707", syllabus: "o-level-accounting-7707", topics: TOPICS["7707"] },
  { label: "AS 9706", syllabus: "a-level-accounting-9706", topics: TOPICS["9706"] },
];
const ECONOMICS = [
  { label: "IGCSE 0455", syllabus: "igcse-economics-0455", topics: TOPICS["0455"] },
  { label: "O Level 2281", syllabus: "o-level-economics-2281", topics: TOPICS["2281"] },
];

const jump =
  "inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-4 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:border-white/25 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Every multiple choice paper with papers to sit on the past paper pages, timed and marked there. */
const TIMED = MCQ_SYLLABUSES.flatMap((s) => {
  const files = syllabusByPaperCode(s.code);
  const num = String(s.paper);
  const count = papersFor(s.code).filter((p) => p.num === num && p.mcq).length;
  return files && count ? [{ key: s.slug, href: paperNumberHref(files.slug, num), label: syllabusName(s), num, count }] : [];
});

export default async function PastPaperMcqHub() {
  // Read next: the Paper 1 multiple-choice guides from The Exam Room.
  const tips = (await allArticles()).filter((a) => a.slug.endsWith("-mcq-tips"));
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past paper MCQ checker", path: "/tools/past-paper-mcq" }])} />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past paper MCQ checker" }]} />
        <h1 className="mt-8 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">
          Do a real Paper 1. Get it marked in a second.
        </h1>
        <nav aria-label="On this page" className="mt-8 flex flex-wrap gap-2">
          <a href="#topics" className={jump}>
            Accounting by topic
          </a>
          <a href="#economics" className={jump}>
            Economics by topic
          </a>
          <a href="#timed" className={jump}>
            Timed papers
          </a>
        </nav>

        <Section id="topics" title="Accounting, one topic at a time">
          <LevelPractice subject="Accounting" levels={ACCOUNTING} />
        </Section>

        <Section id="economics" title="Economics, one topic at a time">
          <LevelPractice subject="Economics" levels={ECONOMICS} />
        </Section>

        <Section id="timed" title="Whole papers, timed and marked">
          <ul className="pc-surface overflow-hidden rounded-card py-2">
            {TIMED.map((t) => (
              <li key={t.key}>
                <Link
                  prefetch={false}
                  href={t.href}
                  className="row-link flex min-h-14 flex-col justify-center gap-0.5 px-5 py-3 text-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold"
                >
                  <span className="min-w-0 text-base font-semibold">{t.label}</span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    Paper {t.num}, {t.count} {t.count === 1 ? "paper" : "papers"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-base leading-relaxed text-muted-foreground">
            For AS and A Level Economics one topic at a time, use the{" "}
            <Link prefetch={false} href="/past-papers/topics" className="font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
              past paper questions by topic
            </Link>
            . Business has no multiple choice paper. For A Level Accounting, the multiple choice paper is the AS Paper 1.
          </p>
        </Section>

        <Section title="How it works">
          <ol className="list-decimal space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>Choose your level and a topic. Real past paper questions come up one at a time.</li>
            <li>Tap your answer. See why the right one is right, why yours was wrong, and one rule to remember.</li>
            <li>At the end of a set, see the two things to fix first.</li>
            <li>For a whole paper, choose one from the timed papers. The timer runs for the same time as the real exam, and your answers are marked the moment you finish.</li>
          </ol>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground">
            The questions belong to Cambridge and are shown as they appear in the official papers. The answers come from the official mark
            scheme. The reasons are not from Cambridge.
          </p>
        </Section>

        <section aria-labelledby="about-mcq" className="mt-12">
          <h2 id="about-mcq" className="text-sm font-semibold text-muted-foreground">About this checker</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">
            Multiple choice papers are the easiest to practise and the most boring to mark. Do real Cambridge questions one topic at a time, or
            a whole past paper under exam timing, and see your score and the questions you got wrong straight away.
          </p>
        </section>

        <TrialBox
          from="tools:past-paper-mcq"
          title="Know your score. Fix the gaps."
          body="If the same topics keep costing you marks, bring your marked papers to a free trial lesson and I will go through them with you."
        />

        <RelatedLinks links={tips.map((a) => ({ href: `/blog/${a.slug}`, label: a.title }))} />
      </div>
    </MarketingShell>
  );
}
