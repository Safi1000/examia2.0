import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { CityReviews } from "@/components/landing/CityReviews";
import { FaqList, MarketingShell } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { CITY_PAGES } from "@/lib/city-pages";
import { CITY_SUBJECT_PAGES } from "@/lib/city-subject-pages";
import { PERSON_ID, absolute, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { LEVEL_PAGES, SUBJECT_PAGES, levelPath, tuitionPath } from "@/lib/subjects";
import { DEFAULT_SCHEDULE, LEVEL_LABEL, RECORDING_HOURS, span, type LevelKey } from "@/lib/timetable";

/**
 * Online classes for students anywhere in Pakistan: the one page that links
 * every Pakistan city page and every subject page inside them. Facts are the
 * ones already on /online-classes, the city pages and the private candidate guide.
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

/** The weekly blocks per level, from the standard timetable (same table as the online classes page). */
function blocks() {
  const order: LevelKey[] = ["A2", "O", "AS"];
  return order.map((level) => {
    const slots = DEFAULT_SCHEDULE.slots.filter((s) => s.level === level).sort((a, b) => a.start.localeCompare(b.start));
    return { level, from: slots[0]?.start ?? "", to: slots[slots.length - 1]?.end ?? "", subjects: slots.map((s) => s.subject) };
  });
}

const faq = [
  {
    q: "Can I join from any city in Pakistan?",
    a: "Yes. The classes are live on Google Meet, so you join from home in any city. The times are Pakistan time, so nothing needs converting.",
  },
  {
    q: "Do you teach in person anywhere?",
    a: "Yes, in Rawalpindi and Islamabad, Monday to Friday between 3 pm and 9:30 pm. Everywhere else in Pakistan the classes are live online.",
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
    q: "I am a private candidate. Can I join?",
    a: "Yes. In Pakistan, private candidates enter Cambridge exams through the British Council. My private candidate guide explains registration, deadlines and the documents step by step.",
  },
  {
    q: "How much are the classes?",
    a: "Fees depend on your level and how many subjects you take. Book the free trial lesson or message me on WhatsApp and you get the exact fee for your subjects.",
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
          provider: { "@type": "Person", "@id": PERSON_ID, name: "Hamza" },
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
          I teach Accounting, Business and Economics live on Google Meet, in the evening on Pakistan time. You join from home in any city, and I
          mark your test every week.
        </p>

        <Section title="Class times" intro={<p>Monday to Friday, Pakistan time. Each subject is a 40 minute class.</p>}>
          <Table
            caption="Weekly class times"
            head={["Level", "Time", "Subjects"]}
            rows={blocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
        </Section>

        <Section title="Find your city">
          <ul className="space-y-6">
            {CITY_PAGES.map((c) => {
              const subjects = CITY_SUBJECT_PAGES.filter((p) => p.city.slug === c.slug);
              return (
                <li key={c.slug}>
                  <h3 className="text-xl font-bold text-ink">
                    <Link href={`/online-classes/${c.slug}`} className="transition-colors duration-150 hover:text-muted-foreground">
                      {c.city}
                    </Link>
                  </h3>
                  {subjects.length > 0 && (
                    <p className="mt-2 text-base leading-relaxed text-body">
                      {subjects.map((p, i) => (
                        <span key={p.path}>
                          {i > 0 && ", "}
                          <Link href={p.path} className={link}>
                            {p.subject.subject}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-8 text-lg leading-relaxed text-body">
            Not in one of these cities? The classes are the same from anywhere in Pakistan. Start with the{" "}
            <Link href="/online-classes" className={link}>
              online classes page
            </Link>
            .
          </p>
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
            I teach in person in Rawalpindi and Islamabad, Monday to Friday between 3 pm and 9:30 pm, and live online for everyone else. The page for{" "}
            <Link href="/online-classes/islamabad-rawalpindi" className={link}>
              Islamabad and Rawalpindi
            </Link>{" "}
            has the details.
          </p>
        </Section>

        <Section title="Private candidates in Pakistan">
          <p className="text-lg leading-relaxed text-body">
            If you are entering without a school, you register through the British Council. My{" "}
            <Link href="/private-candidates/pakistan" className={link}>
              private candidate guide
            </Link>{" "}
            walks through registration, the deadlines and the documents, step by step.
          </p>
        </Section>

        <TrialBox from="city:pakistan" title="Try one class. Then decide." body="Join a real class at your level, free, and see how it works before you decide." />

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
            { href: "/tools", label: "Free study tools" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
