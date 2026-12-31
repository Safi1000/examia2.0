import { StartWords } from "@/components/study/NextStart";
import { hasNextStart } from "@/lib/next-start";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { CityReviews } from "@/components/landing/CityReviews";
import { CitySchools } from "@/components/landing/CitySchools";
import { FaqList, MarketingShell } from "@/components/landing/MarketingShell";
import { TrackedLink } from "@/components/landing/TrackedLink";
import "@/components/landing/public-calm.css";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { CITY_PAGES, cityPage } from "@/lib/city-pages";
import { EXAMINER_REPORTS_HUB } from "@/lib/examiner-reports";
import { TIMETABLE_HUB } from "@/lib/exam-timetable";
import { waTextLink } from "@/lib/landing";
import { PERSON_ID, absolute, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { LEVEL_PAGES, SUBJECT_PAGES, levelPath, tuitionPath } from "@/lib/subjects";
import { LEVEL_LABEL, RECORDING_HOURS, classDaysWords, levelBlocks, noClassLine, span } from "@/lib/timetable";

/**
 * Islamabad and Rawalpindi: the one city page, because I teach there in person.
 * It also holds what used to be on the three subject pages for these cities and
 * on the question page about in person classes. Every other address under
 * /online-classes/ is either its own folder or forwards (next.config.ts).
 */
export const dynamicParams = false;
export function generateStaticParams() {
  return CITY_PAGES.map((c) => ({ city: c.slug }));
}

type Props = { params: Promise<{ city: string }> };

const title = "Accounting, Business, Economics Tutor in Islamabad";
const description =
  "I teach O Level, IGCSE and A Level Accounting, Business and Economics in person in Rawalpindi and Islamabad, and live online. Free trial lesson.";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = cityPage((await params).city);
  if (!c) return {};
  const url = `/online-classes/${c.slug}`;
  return {
    title: fitTitle(title),
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  };
}

const link = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

const IN_PERSON_CHAT = waTextLink("Hi, I'd like to know the days and times for your in person classes in Rawalpindi and Islamabad.");

const faq = [
  {
    q: "Can I take all three subjects in person?",
    a: "Yes. I teach Accounting, Business and Economics in person in Rawalpindi and Islamabad, for O Level, IGCSE, AS and A Level. Message me on WhatsApp for the days and times of your subjects.",
  },
  {
    q: "Can I switch from in person to online later?",
    a: "Message me. The syllabus and pace are the same, so moving between the two is simple to plan.",
  },
  {
    q: "Do in person students get recordings?",
    a: `Ask me on WhatsApp. Recordings are mainly for online students, who can watch each class for ${RECORDING_HOURS} hours. I can switch them on for in person students too.`,
  },
  {
    q: "Is there a free trial for in person classes?",
    a: "Message me on WhatsApp and I will tell you what is open.",
  },
  {
    q: "Can I join as a private candidate?",
    a: "Yes. The classes are the same whether your school enters you or you enter on your own.",
  },
];

export default async function CityClassesPage({ params }: Props) {
  const c = cityPage((await params).city);
  if (!c) notFound();
  const path = `/online-classes/${c.slug}`;
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: c.city, path },
        ])}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "O Level, IGCSE and A Level classes in Islamabad and Rawalpindi, in person and online",
          serviceType: "Accounting, Business and Economics classes for O Level, IGCSE, AS and A Level",
          url: absolute(path),
          provider: { "@type": "Person", "@id": PERSON_ID, name: "Hamza Sadakat" },
          areaServed: ["Islamabad", "Rawalpindi"].map((name) => ({ "@type": "City", name, containedInPlace: { "@type": "Country", name: "Pakistan" } })),
        }}
      />
      <JsonLd data={faqLd(faq)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Online classes", href: "/online-classes" }, { name: c.city }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          O Level and A Level Accounting, Business and Economics teacher in Islamabad and Rawalpindi
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          I teach in person in Rawalpindi and Islamabad. I also teach live online, if you would rather not travel. The subjects, the syllabus and
          the weekly tests I mark are the same.
        </p>

        <Section title="In person or online?">
          <ul className="list-disc space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">In person:</strong> in Rawalpindi and Islamabad. Pick this if you study better in a room and the
              travel is easy for you.
            </li>
            <li>
              <strong className="text-foreground">Online:</strong> live on Google Meet, {classDaysWords()}. Pick this if the travel would eat the
              time you need for revision.
            </li>
          </ul>
        </Section>

        <Section title="Where and when I teach in person">
          <p className="text-lg leading-relaxed text-body">
            I share the place, the days and the times on WhatsApp. I can also tell you what the class is covering this week.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-body">
            <TrackedLink href={IN_PERSON_CHAT} props={{ from: `city:${c.slug}:in_person` }} className={`font-semibold ${link}`}>
              Message me for the in person days and times
            </TrackedLink>
          </p>
        </Section>

        <Section title="Live online class times" intro={<p>{classDaysWords()}, Pakistan time. Each subject is a 40 minute class.</p>}>
          <Table
            caption="Weekly online class times"
            head={["Level", "Time", "Subjects"]}
            rows={levelBlocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
          {(hasNextStart() || noClassLine()) && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{hasNextStart() ? <StartWords kind="line" /> : noClassLine()}</p>}
        </Section>

        <Section title="What I teach" intro={<p>All three subjects, in person and online.</p>}>
          <ul className="space-y-8">
            {SUBJECT_PAGES.map((s) => (
              <li key={s.slug}>
                <h3 className="text-xl font-bold text-ink">
                  <Link href={tuitionPath(s.slug)} className="transition-colors duration-150 hover:text-muted-foreground">
                    {s.subject}
                  </Link>
                </h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
                  {s.levels.map((l) => (
                    <li key={l.level}>
                      <strong className="text-foreground">{l.codes}:</strong> {l.body}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-base leading-relaxed text-body">
                  Full topic lists:{" "}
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
          <p className="mt-8 text-lg leading-relaxed text-body">
            I teach Pearson Edexcel too. Send me your specification on WhatsApp before the trial, so I can check the match.
          </p>
        </Section>

        <CitySchools title="Entering without a school" places={["Islamabad", "Rawalpindi"]}>
          <p>
            No Rawalpindi school on Cambridge&apos;s list accepts private candidates. If you live there, look at the Islamabad schools or the
            British Council, which has an office in Islamabad.
          </p>
          <p>
            My{" "}
            <Link href="/private-candidates/pakistan" className={link}>
              private candidate guide
            </Link>{" "}
            explains how to register, the deadlines and the documents you need.
          </p>
        </CitySchools>

        <TrialBox from={`city:${c.slug}`} title="Try one class before you decide" body="Join a real class at your level, free, and see how it works." />

        <CityReviews />

        <Section title="Questions">
          <FaqList items={faq} />
        </Section>

        <RelatedLinks
          links={[
            { href: "/online-classes/pakistan", label: "Online classes across Pakistan" },
            { href: "/past-papers/2027-changes", label: "What changes in the 2027 syllabuses" },
            { href: TIMETABLE_HUB, label: "Exam dates" },
            { href: EXAMINER_REPORTS_HUB, label: "Examiner reports in plain words" },
            { href: "/past-papers", label: "Past papers with mark schemes" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
