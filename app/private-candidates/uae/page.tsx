import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { articleLd, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { classDaysWords, classHours } from "@/lib/timetable";

/**
 * Private candidates in the UAE: how to enter Cambridge IGCSE and AS/A Level
 * through the British Council. Facts are from the British Council UAE
 * candidate information flyers and declaration form only; update the table
 * when the May / June 2027 flyer is out.
 */
const title = "IGCSE, A Level Private Candidate UAE: How to Register, 2027";
const description =
  "How to sit Cambridge IGCSE and A Level as a private candidate in the UAE: British Council registration, documents, the No Objection Certificate and deadlines.";
const PUBLISHED = "2026-10-23";
const UPDATED = "2026-12-29";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/private-candidates/uae" },
  openGraph: { title, description, url: "/private-candidates/uae", type: "article", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const FAQ = [
  {
    q: "I am still enrolled at a school. Can I enter a subject privately?",
    a: "Yes, if your school agrees. The declaration form has a box for exactly this: if you are at a school recognised by the Ministry of Education, you attach a No Objection Certificate from that school.",
  },
  {
    q: "Can I register at two centres, to be safe?",
    a: "No. The British Council allows one exam centre and one exam board per session, so choose before you register.",
  },
  {
    q: "I missed the regular deadline. Is it too late?",
    a: "Not straight away. After the regular window, a late stage runs for several weeks at a higher fee. For May / June 2026 it ran from 14 February to 10 April 2026.",
  },
  {
    q: "Can I get my fee back if I change my mind?",
    a: "No. The British Council says exam fees cannot be refunded or passed to someone else, and they do not move to a later session.",
  },
];

export default function PrivateCandidatesUae() {
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Private candidate guide, UAE", path: "/private-candidates/uae" },
        ])}
      />
      <JsonLd
        data={articleLd({ path: "/private-candidates/uae", headline: title, description, datePublished: PUBLISHED, dateModified: UPDATED })}
      />
      <JsonLd data={faqLd(FAQ)} />

      <article className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Private candidate guide, UAE" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          Sitting IGCSE or A Level as a private candidate in the UAE
        </h1>
        <p className="mt-4 text-base text-muted-foreground">Updated 29 December 2026.</p>

        <Section title="Read these two rules first">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Certificates are not endorsed by the Ministry of Education.</strong> The British Council says
              this applies to certificates it issues. If you plan to continue studying in the UAE, ask the university or school what it accepts
              before you pay.
            </li>
            <li>
              <strong className="text-foreground">One centre, one board, one session.</strong> You can register with only one exam centre and
              one exam board for a given session.
            </li>
          </ul>
        </Section>

        <Section title="How registration works">
          <ol className="list-decimal space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Register online with the British Council.</strong> Choose the session, Cambridge as the board, and
              your subjects. Check every syllabus code, and Business in particular: from 2027, IGCSE Business is 0264 and O Level Business is
              7081.
            </li>
            <li>
              <strong className="text-foreground">Send your documents within three working days.</strong> Email them to the British Council&apos;s
              Dubai school exams team, or take them to a British Council office. The declaration form says your registration stays incomplete
              until they arrive.
            </li>
            <li>
              <strong className="text-foreground">Pay the fee.</strong> If you pay at the office, the fee is due when you hand in your documents,
              by cash or credit card.
            </li>
            <li>
              <strong className="text-foreground">Sit the exams.</strong> The British Council has offices in Abu Dhabi, Dubai and Sharjah.
              Candidates registered at the Sharjah office sit their exams in Dubai.
            </li>
          </ol>
        </Section>

        <Section title="Documents to keep ready">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Your passport or Emirates ID, valid, the original and a copy.</li>
            <li>Three passport size photographs taken within the last six months.</li>
            <li>A copy of your online registration summary.</li>
            <li>The signed candidate declaration form.</li>
            <li>A No Objection Certificate. If you are at a school recognised by the Ministry of Education, it comes from that school.</li>
          </ul>
        </Section>

        <Section
          title="Deadlines"
          intro={
            <p>
              The British Council publishes a registration schedule for every session. After the regular window, a late stage runs for a few
              weeks at a higher fee. These are the latest published Cambridge dates.
            </p>
          }
        >
          <Table
            caption="British Council UAE Cambridge registration dates"
            head={["Session", "Regular registration", "Late stage 1"]}
            rows={[
              ["May / June 2026", "2 December 2025 to 13 February 2026", "14 February to 10 April 2026"],
              ["October / November 2026", "26 June to 7 August 2026", "8 August to 14 September 2026"],
              ["May / June 2027", "7 December 2026 to 12 February 2027", "13 February to 9 April 2027"],
            ]}
          />
        </Section>

        <Section title="Fees">
          <p className="text-lg leading-relaxed text-body">
            You pay for each subject. The British Council says the exact fee for each exam is inside its online{" "}
            <a href="https://internationalschools.britishcouncil.org/students/private-candidates/registration" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current" rel="noopener">
              registration system (SRS)
            </a>
            , so look there for the price for your session. You cannot get the fee back, pass it to someone else or move it to a later session.
            Check your subjects and paper options before you pay.
          </p>
        </Section>

        <Section title="Plan back from the deadline">
          <p className="text-lg leading-relaxed text-body">
            Registration for May / June 2027 is open, and the regular deadline is 12 February 2027. Three things are worth doing now:
          </p>
          <ul className="mt-5 list-disc space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Ask for the No Objection Certificate early.</strong> If it comes from your school, it is out of
              your hands until the school writes it.
            </li>
            <li>
              <strong className="text-foreground">Get the photos and copies done.</strong> You have only three working days after registering
              online to send everything.
            </li>
            <li>
              <strong className="text-foreground">Settle your subject list.</strong> The fee cannot be refunded or moved to a later session, so
              decide on subjects and paper options first.
            </li>
          </ul>
          <p className="mt-6 text-lg leading-relaxed text-body">
            Then the work that actually decides your grade: <Link href="/past-papers" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">past papers</Link>, marked properly. Classes run from {classHours(1).from} to {classHours(1).to} UAE time,{" "}
            {classDaysWords()}, and the <Link href="/online-classes/gulf#uae" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Gulf page</Link> shows each class on your clock.
          </p>
        </Section>

        <TrialBox
          from="private-candidates:uae"
          classes
          title="Classes for private candidates"
          body="Private candidates in the UAE join the same live classes as school students, and every weekly test is marked by me with written feedback. The first lesson is free."
        />

        <Section title="Questions private candidates ask">
          <FaqList items={FAQ} />
        </Section>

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
            How British Council registration works in the UAE, the documents to keep ready, the deadlines, and
            the two rules to check before you pay.
            In short: you register online with the British Council, send your documents within three working days, then pay the fee. You can
            register with only one exam centre and one exam board per session, and the British Council says the certificates it issues are not
            endorsed by the Ministry of Education.
          </p>
        </section>

        <p className="mt-12 text-sm leading-relaxed text-faint">
          Sources:{" "}
          <a href="https://www.britishcouncil.ae/sites/default/files/cambridge_candidate_information_flyer_june_2026.pdf" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            British Council UAE, Cambridge candidate information, May / June 2026
          </a>
          ,{" "}
          <a href="https://www.britishcouncil.ae/sites/default/files/candidate_information_flyer_-_oct_nov_2026.pdf" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            October / November 2026
          </a>
          ,{" "}
          <a href="https://www.britishcouncil.ae/sites/default/files/declaration_by_candidate_0.pdf" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            declaration by candidate
          </a>
          ,{" "}
          <a href="https://internationalschools.britishcouncil.org/students/private-candidates/registration" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
            British Council, exam registration
          </a>
          . Fees and dates change each session: always confirm with the British Council before you pay.
        </p>
      </article>
    </MarketingShell>
  );
}
