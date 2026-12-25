import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { articleLd, breadcrumbLd, fitTitle } from "@/lib/seo";
import { classDaysWords, classHours } from "@/lib/timetable";

/**
 * Private candidates in Saudi Arabia. The British Council Saudi Arabia pages
 * publish less than the UAE and Pakistan ones (no current deadline table,
 * fee list or document list for school exams), so this guide says only what
 * they say and gives the questions to put to the office. Add a dates table
 * once the British Council publishes one.
 */
const title = "Private Candidate Guide Saudi Arabia: IGCSE and A Level";
const description =
  "How to sit Cambridge IGCSE and A Level as a private candidate in Saudi Arabia through the British Council in Riyadh, Jeddah or Al Khobar, and what to ask first.";
const PUBLISHED = "2026-10-23";
const UPDATED = "2026-12-25";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/private-candidates/saudi-arabia" },
  openGraph: { title, description, url: "/private-candidates/saudi-arabia", type: "article", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

export default function PrivateCandidatesSaudiArabia() {
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Private candidate guide, Saudi Arabia", path: "/private-candidates/saudi-arabia" },
        ])}
      />
      <JsonLd
        data={articleLd({ path: "/private-candidates/saudi-arabia", headline: title, description, datePublished: PUBLISHED, dateModified: UPDATED })}
      />

      <article className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Private candidate guide, Saudi Arabia" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          Sitting IGCSE or A Level as a private candidate in Saudi Arabia
        </h1>
        <p className="mt-4 text-base text-muted-foreground">Updated 25 December 2026.</p>

        <Section title="Who handles your entry">
          <p className="text-lg leading-relaxed text-body">
            Without a school, you enter Cambridge exams through the British Council, which has a separate registration route for private
            candidates. It has offices in Riyadh, in the Diplomatic Quarter, and in Jeddah and Al Khobar. Contact the one nearest you: it is
            also where special arrangement requests and corrections go.
          </p>
        </Section>

        <Section title="The two sessions">
          <p className="text-lg leading-relaxed text-body">
            Cambridge exams run in May / June and in October / November. Each exam board has its own
            registration dates, so the dates for Cambridge are not the same as the dates for Pearson Edexcel.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-body">
            For May / June 2027, the normal Cambridge deadline in Saudi Arabia is <strong className="text-foreground">12 February 2027</strong>.
            Late stage 1 closes on 9 April 2027 and costs more.
          </p>
        </Section>

        <Section title="Three rules the British Council states">
          <ul className="list-disc space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Late entry costs more.</strong> You may be able to register after the deadline, but late
              registration carries extra fees.
            </li>
            <li>
              <strong className="text-foreground">Special arrangements close early.</strong> Apply to the office as soon as you can, with a
              medical certificate issued in the last two years. The office asks for at least six weeks, but Cambridge stops taking requests for
              May / June 2027 on 21 February.
            </li>
            <li>
              <strong className="text-foreground">Mistakes have a deadline too.</strong> If anything in your entry is wrong, contact the
              office straight away. Each session has a cut-off for corrections.
            </li>
          </ul>
        </Section>

        <Section title="What to ask the office before you pay">
          <ol className="list-decimal space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>Do I have to pay by the deadline as well, or only register?</li>
            <li>What is the fee for each of my subjects, and can it be refunded if I withdraw?</li>
            <li>Which documents do you need from me, and how do I send them?</li>
            <li>Where will I sit the exams?</li>
            <li>If I am still enrolled at a school, do I need anything from it?</li>
          </ol>
          <p className="mt-5 text-lg leading-relaxed text-body">
            Write the answers down with the date and the name of the person you spoke to. If anything changes later, you have a record.
          </p>
        </Section>

        <Section title="Fitting study around a Saudi week">
          <p className="text-lg leading-relaxed text-body">
            The school week here runs Sunday to Thursday, and my classes run {classDaysWords()}, from {classHours(2).from} Saudi time. The{" "}
            <Link href="/online-classes/riyadh" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Riyadh</Link> and{" "}
            <Link href="/online-classes/jeddah" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Jeddah</Link> pages show every class on your clock and how
            the two weeks fit together.
          </p>
        </Section>

        <TrialBox
          from="private-candidates:saudi-arabia"
          classes
          title="Your entry. My marking."
          body="Private candidates in Saudi Arabia join the same live classes as school students, and every weekly test is marked by me with written feedback. Start with one free lesson."
        />

        <RelatedLinks
          links={[
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
          ]}
        />

        <section aria-labelledby="about-guide" className="mt-12 border-t border-hairline pt-6">
          <h2 id="about-guide" className="text-sm font-semibold text-muted-foreground">About this guide</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">
            The British Council in Saudi Arabia publishes less detail online than it does in the UAE or Pakistan. This
            guide sticks to what it does say, and lists the questions to ask the office before you pay anything.
            In short: without a school, you enter Cambridge exams through the British Council, which has a separate registration route for
            private candidates and offices in Riyadh, Jeddah and Al Khobar. Cambridge exams run in May / June and in October / November.
          </p>
        </section>

        <p className="mt-12 text-sm leading-relaxed text-faint">
          Sources:{" "}
          <a href="https://www.britishcouncil.sa/en/exam/igcse-school/register" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            British Council Saudi Arabia, how to register
          </a>
          ,{" "}
          <a href="https://www.britishcouncil.sa/en/exam/igcse-school/register/dates-deadlines" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            registration dates and deadlines
          </a>
          ,{" "}
          <a href="https://www.britishcouncil.sa/english/schools/riyadh/mens" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            Riyadh office
          </a>
          . Fees and dates change each session: always confirm with the British Council before you pay.
        </p>
      </article>
    </MarketingShell>
  );
}
