import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { ASKED_QUESTIONS, askedPath } from "@/lib/asked-questions";
import { breadcrumbLd, fitTitle } from "@/lib/seo";

const title = "Questions Students and Parents Ask Before Joining";
const description =
  "Straight answers about my O Level, IGCSE and A Level classes: how they work, studying, exams and results, and which subject to take.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/questions" },
  openGraph: { title, description, url: "/questions", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const row =
  "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

/** Study and exam questions; everything else that is not a comparison is about the classes. */
const STUDY = ["starting-from-zero", "finish-syllabus-in-time", "teacher-or-self-study", "how-many-past-papers-should-i-do", "last-week-before-the-exam", "how-many-hours-should-i-study", "is-accounting-hard", "is-economics-hard", "is-business-hard"];
const EXAMS = ["a-level-in-one-year", "a-level-without-o-level", "marks-for-points-not-in-mark-scheme", "old-past-papers-2027-syllabus", "when-are-cambridge-results", "which-cambridge-zone-am-i-in", "cambridge-or-edexcel-which-board"];

export default function QuestionsHub() {
  const used = new Set([...STUDY, ...EXAMS]);
  const pick = (slugs: string[]) => slugs.map((s) => ASKED_QUESTIONS.find((q) => q.slug === s)).filter((q) => q !== undefined);
  const GROUPS = [
    { title: "About the classes", list: ASKED_QUESTIONS.filter((q) => q.kind !== "comparison" && !used.has(q.slug)).sort((a, b) => Number(b.slug === "who-is-hamza-teaches") - Number(a.slug === "who-is-hamza-teaches")) },
    { title: "Studying and exams", list: pick([...STUDY, ...EXAMS]) },
    { title: "Comparisons", list: ASKED_QUESTIONS.filter((q) => q.kind === "comparison") },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Questions", path: "/questions" }])} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Questions" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">Questions students and parents ask me before joining</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          Each one has its own page with a straight answer. If yours is not here, message me on WhatsApp. I answer everything myself.
        </p>
        {GROUPS.map((g) => (
          <Section key={g.title} title={g.title}>
            <ul className="space-y-4 text-lg leading-relaxed">
              {g.list.map((q) => (
                <li key={q.slug}>
                  <Link prefetch={false} href={askedPath(q.slug)} className={row}>
                    {q.question}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ))}
        <TrialBox from="questions:hub" title="Try one class. Then decide." body="Join a real class at your level, free, and see how it works before you decide." classes />
      </div>
    </MarketingShell>
  );
}
