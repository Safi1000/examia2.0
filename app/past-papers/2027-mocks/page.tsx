import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { MockRows } from "@/components/past-papers/MockRows";
import { Crumbs, Section } from "@/components/study/StudyBits";
import { inlineLink } from "@/components/tools/ToolBits";
import { MOCKS, MOCKS_PATH, mockHref, mockQuestions } from "@/lib/mocks-2027";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import "@/components/landing/public-calm.css";

const title = "2027 Paper 1 Mocks: 0452, 7707, 0455 and 2281";
const description = "Free Paper 1 mocks with 40 questions, the new length for 2027. Real Cambridge past paper questions in Accounting and Economics, marked at the end with reasons.";

export const metadata: Metadata = {
  title: { absolute: fitTitle(title) },
  description,
  alternates: { canonical: MOCKS_PATH },
  openGraph: { title, description, url: MOCKS_PATH, type: "website", images: ["/opengraph-image"] },
};

/** The one official paper in the new shape, gone through question by question. */
const SPECIMEN = {
  Accounting: "/blog/7707-0452-specimen-paper-2027",
  Economics: "/blog/2281-0455-specimen-paper-2027",
};

export default function MocksPage() {
  const mine = MOCKS.reduce((n, m) => n + m.mine, 0);
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }, { name: "2027 mocks", path: MOCKS_PATH }])} />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop />
        <div>
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: "2027 mocks" }]} />
        </div>
        <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">2027 Paper 1 mocks</h1>
        <p className="mt-4 max-w-[58ch] text-lg leading-relaxed text-muted-foreground">
          From 2027, Paper 1 in Accounting and Economics has 40 questions. Old papers have 35 or 30. These mocks put real past paper questions into the new length and topic mix.
        </p>

        {(["Accounting", "Economics"] as const).map((subject) => {
          const list = MOCKS.filter((m) => m.subject === subject);
          const [o, i] = list[0].levels;
          return (
            <section key={subject} aria-labelledby={`${subject}-h`} className="mt-12">
              <h2 id={`${subject}-h`} className="text-2xl font-bold leading-tight text-foreground md:text-3xl">
                {subject}
              </h2>
              <p className="mt-2 text-base tabular-nums text-muted-foreground">
                For {i.level} {i.code} and {o.level} {o.code}
              </p>
              <MockRows
                rows={list.map((m) => ({
                  id: m.id,
                  href: mockHref(m.id),
                  name: `Mock ${m.n}`,
                  detail: `40 questions, ${m.minutes} minutes`,
                  answers: mockQuestions(m.id)
                    .map((q) => q.correct)
                    .join(""),
                }))}
              />
              <p className="mt-2 text-base leading-relaxed text-muted-foreground">
                Cambridge has made one 2027 specimen paper. Save it for last.{" "}
                <Link prefetch={false} href={SPECIMEN[subject]} className={inlineLink}>
                  See what is in the {subject} specimen
                </Link>
              </p>
            </section>
          );
        })}

        <Section title="How I made them">
          <div className="max-w-[62ch] space-y-4 text-lg leading-relaxed text-body">
            <p>
              The questions come from Cambridge papers of 2022 to 2025. I left out questions on content that is not in the 2027 syllabus. No question is used twice. Each topic gets the same number of questions as in Cambridge&apos;s 2027 specimen paper.
            </p>
            <p>
              Old papers do not cover everything that is new. So I wrote {mine} of the {MOCKS.length * 40} questions myself. Each one says so beside it.
            </p>
            <p>
              The real paper can also use diagrams and tables. These mocks are in words only, so practise those from{" "}
              <Link prefetch={false} href="/past-papers/topics" className={inlineLink}>
                past papers by topic
              </Link>{" "}
              too.
            </p>
          </div>
          <p className="mt-8 max-w-[62ch] text-sm leading-relaxed text-faint">Past paper questions belong to Cambridge. The choice, the order and the reasons are mine.</p>
        </Section>
      </div>
    </MarketingShell>
  );
}
