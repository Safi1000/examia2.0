import { StartWords } from "@/components/study/NextStart";
import { hasNextStart } from "@/lib/next-start";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { CityReviews } from "@/components/landing/CityReviews";
import { CitySchools } from "@/components/landing/CitySchools";
import { FaqList, MarketingShell } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { EXAMINER_REPORTS_HUB } from "@/lib/examiner-reports";
import { TIMETABLE_HUB } from "@/lib/exam-timetable";
import { PERSON_ID, absolute, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { LEVEL_PAGES, SUBJECT_PAGES, levelPath, tuitionPath } from "@/lib/subjects";
import { LEVEL_LABEL, RECORDING_HOURS, classDaysWords, levelBlocks, noClassLine, span } from "@/lib/timetable";

/**
 * Online classes for students anywhere in Pakistan. The Karachi and Lahore
 * pages and their subject pages were folded in here on 29 Dec 2026 (they forward
 * in next.config.ts); what differs by city is the table of Cambridge schools.
 */
const path = "/online-classes/pakistan";
const title = "Online O and A Level Classes in Pakistan";
const description =
  "Online O Level, IGCSE and A Level Accounting, Business and Economics classes for students in Pakistan. Live on Pakistan time, recorded, weekly marked tests.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const link = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

const faq = [
  {
    q: "Can I join from any city in Pakistan?",
    a: "Yes. The classes are live on Google Meet, so you join from home in any city. The times are Pakistan time, so nothing needs converting.",
  },
  {
    q: "Do you have an academy in Karachi or Lahore?",
    a: "No. I teach in person only in Rawalpindi and Islamabad. Everywhere else in Pakistan the classes are live online, so you study from home.",
  },
  {
    q: "What if the power or the internet goes during class?",
    a: `Every class is recorded and the recording stays open for ${RECORDING_HOURS} hours, so a power cut or a weak signal does not mean a missed lesson.`,
  },
  {
    q: "Which exam boards do you teach?",
    a: "Cambridge O Level, IGCSE, AS and A Level, and Pearson Edexcel International GCSE and International A Level, in Accounting, Business and Economics. If you are on Edexcel, send me your specification on WhatsApp before the trial.",
  },
  {
    q: "Can I join if my school teaches the subject too?",
    a: "Yes. The classes focus on exam technique and past papers, so they work beside what your school covers.",
  },
  {
    q: "I am a private candidate. Can I join?",
    a: "Yes. The classes are the same, and I mark your test every week. My private candidate guide explains how to register, the deadlines and the documents.",
  },
];

export default function OnlineClassesPakistan() {
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: "Pakistan", path },
        ])}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Online O Level, IGCSE and A Level classes for students in Pakistan",
          serviceType: "Accounting, Business and Economics classes for Cambridge O Level, IGCSE, AS and A Level",
          url: absolute(path),
          provider: { "@type": "Person", "@id": PERSON_ID, name: "Hamza Sadakat" },
          areaServed: { "@type": "Country", name: "Pakistan" },
        }}
      />
      <JsonLd data={faqLd(faq)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Online classes", href: "/online-classes" }, { name: "Pakistan" }]} />
        <h1 className="mt-8 max-w-[24ch] text-balance text-title leading-[1.1] sm:text-title-lg">
          Online O&nbsp;Level and A&nbsp;Level classes for students in Pakistan
        </h1>
        <p className="mt-5 max-w-[56ch] text-pretty text-lg leading-relaxed text-muted-foreground">
          I teach Accounting, Business and Economics live on Google Meet, afternoon and evening on Pakistan time. You join from home in any city, and I
          mark your test every week.
        </p>

        <Section title="Class times" intro={<p>{classDaysWords()}, Pakistan time. Each subject is a 40 minute class.</p>}>
          <Table
            caption="Weekly class times"
            head={["Level", "Time", "Subjects"]}
            rows={levelBlocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
          {(hasNextStart() || noClassLine()) && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{hasNextStart() ? <StartWords kind="line" /> : noClassLine()}</p>}
        </Section>

        <Section title="Pick your subject">
          <ul className="space-y-6">
            {SUBJECT_PAGES.map((s) => (
              <li key={s.slug}>
                <h3 className="text-xl font-bold text-ink">
                  <Link href={tuitionPath(s.slug)} className="transition-colors duration-150 hover:text-muted-foreground">
                    {s.subject}
                  </Link>
                </h3>
                <p className="mt-1 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{s.intro}</p>
                <p className="mt-2 text-base leading-relaxed text-body">
                  {LEVEL_PAGES.filter((p) => p.subjectSlug === s.slug).map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 && ", "}
                      <Link href={levelPath(p.subjectSlug, p.slug)} className={link}>
                        {p.name}
                      </Link>
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="In person in Rawalpindi and Islamabad">
          <p className="text-lg leading-relaxed text-body">
            I teach in person in Rawalpindi and Islamabad, and live online for everyone else. Message me for the in person days and times. The page for{" "}
            <Link href="/online-classes/islamabad-rawalpindi" className={link}>
              Islamabad and Rawalpindi
            </Link>{" "}
            has the details.
          </p>
        </Section>

        <CitySchools title="Private candidates in Pakistan" places={["Karachi", "Lahore", "Islamabad", "Rawalpindi"]}>
          <p>
            If you are entering without a school, you can register through the British Council, which has offices in Karachi, Lahore and Islamabad.
            Some Cambridge schools take private candidates too, but most do not, so ask before you plan on one.
          </p>
          <p>
            My{" "}
            <Link href="/private-candidates/pakistan" className={link}>
              private candidate guide
            </Link>{" "}
            walks through registration, the deadlines and the documents, step by step.
          </p>
        </CitySchools>

        <TrialBox from="city:pakistan" title="Try one class before you decide" body="Join a real class at your level, free, and see how it works." />

        <CityReviews />

        <Section title="Questions">
          <FaqList items={faq} />
        </Section>

        <RelatedLinks
          links={[
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
            { href: TIMETABLE_HUB, label: "Exam dates" },
            { href: EXAMINER_REPORTS_HUB, label: "Examiner reports in plain words" },
            { href: "/past-papers/2027-changes", label: "What changes in the 2027 syllabuses" },
            { href: "/online-classes/gulf", label: "Class times in the Gulf" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
