import { StartWords } from "@/components/study/NextStart";
import { hasNextStart } from "@/lib/next-start";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { CityReviews } from "@/components/landing/CityReviews";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { GULF_COUNTRIES, GULF_SOURCES, GULF_ZONES, localDay } from "@/lib/gulf-pages";
import { PERSON_ID, absolute, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { RECORDING_HOURS, classDaysWords, classHours, noClassLine } from "@/lib/timetable";

/**
 * Online classes for students in the Gulf: every class on both local clocks,
 * then one short part per country (its school week, and how to enter exams
 * there without a school). Facts and official pages: lib/gulf-pages.ts. The
 * private candidate guides carry the full entry process.
 */
const title = "Online O Level and A Level Classes for Gulf Students";
const description =
  "Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for students in the UAE, Saudi Arabia, Qatar, Oman, Kuwait and Bahrain.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/online-classes/gulf" },
  openGraph: { title, description, url: "/online-classes/gulf", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const DAYS = classDaysWords();
const PK = classHours();
const UAE = classHours(1);
const SAUDI = classHours(2);

const FAQ = [
  {
    q: "Is the timetable in Pakistan time or my time?",
    a: `It is set in Pakistan time, ${DAYS}, ${PK.from} to ${PK.to}. That is ${UAE.from} to ${UAE.to} in the UAE and Oman, and ${SAUDI.from} to ${SAUDI.to} in Saudi Arabia, Qatar, Kuwait and Bahrain.`,
  },
  {
    q: "What if a class starts before my school ends?",
    a: `Watch the recording. Every class is recorded and stays open for ${RECORDING_HOURS} hours, so you can watch it that evening or the next day. I still mark your weekly test.`,
  },
  {
    q: "Can I take subjects at two levels, like AS Economics and O Level Business?",
    a: "Yes. The levels run one after another, not at the same time. Ask me on WhatsApp and I will check your mix with you.",
  },
  {
    q: "My school follows Pearson Edexcel. Can I still join?",
    a: "Yes. Send me your Edexcel specification on WhatsApp before the trial, so I can check how well the classes match it.",
  },
];

const link = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

export default function OnlineClassesGulf() {
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: "Gulf", path: "/online-classes/gulf" },
        ])}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Online O Level, IGCSE and A Level classes for students in the Gulf",
          serviceType: "Accounting, Business and Economics classes for O Level, IGCSE, AS and A Level",
          url: absolute("/online-classes/gulf"),
          provider: { "@type": "Person", "@id": PERSON_ID, name: "Hamza Sadakat" },
          areaServed: GULF_COUNTRIES.map((c) => ({ "@type": "Country", name: c.country })),
        }}
      />
      <JsonLd data={faqLd(FAQ)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Online classes", href: "/online-classes" }, { name: "Gulf" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          O Level and A Level Accounting, Business and Economics classes for students in the Gulf
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          I teach every class live online from Rawalpindi. Here are the class times on your clock, how they fit your school week, and how to enter
          exams where you live.
        </p>

        <Section title="Class times on your clock" intro={<p>{DAYS}. Each class is 40 minutes. You join the ones for your level and your subjects.</p>}>
          <div className="space-y-4">
            {GULF_ZONES.map((z) => (
              <div key={z.countries} className="pc-surface rounded-tile px-5 py-4">
                <h3 className="font-semibold text-foreground">{z.countries}</h3>
                {localDay(z.behindPk).map((d) => (
                  <div key={d.level} className="mt-4">
                    <p className="text-base font-semibold text-foreground">
                      {d.level}, <span className="font-normal text-muted-foreground">{d.time}</span>
                    </p>
                    <ul className="mt-1.5 space-y-1.5 text-base text-body">
                      {d.classes.map((k) => (
                        <li key={k.subject} className="flex justify-between gap-4">
                          <span>{k.subject}</span>
                          <span className="tabular-nums text-muted-foreground">{k.time}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {(hasNextStart() || noClassLine()) && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{hasNextStart() ? <StartWords kind="line" /> : noClassLine()}</p>}
        </Section>

        <Section title="What you get">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Live classes on Google Meet: the full syllabus plus past papers.</li>
            <li>A recording of every class, open for {RECORDING_HOURS} hours.</li>
            <li>A test every week, made and marked by me, with written feedback.</li>
          </ul>
        </Section>

        <Section
          title="Your country"
          intro={
            <p>
              You sit your exams where you live, not in Pakistan. If your school enters you, it handles everything. If you enter on your own, you
              are a private candidate, and the rules differ from country to country. Go to{" "}
              {GULF_COUNTRIES.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && (i === GULF_COUNTRIES.length - 1 ? " or " : ", ")}
                  <a href={`#${c.id}`} className={link}>
                    {c.country}
                  </a>
                </span>
              ))}
              .
            </p>
          }
        >
          <div className="space-y-12">
            {GULF_COUNTRIES.map((c) => {
              const hours = classHours(GULF_ZONES[c.zone].behindPk);
              return (
                <section key={c.id} id={c.id} aria-labelledby={`${c.id}-h`} className="scroll-mt-24">
                  <h3 id={`${c.id}-h`} className="text-xl font-bold text-ink">
                    {c.country}
                  </h3>
                  <p className="mt-3 text-lg leading-relaxed text-body">
                    <strong className="text-foreground">Class time:</strong> {hours.from} to {hours.to}, {DAYS}.
                  </p>
                  <h4 className="mt-5 text-lg font-semibold text-foreground">School week</h4>
                  <div className="mt-2 space-y-3 text-lg leading-relaxed text-body">
                    {c.week.map((t) => (
                      <p key={t.slice(0, 32)}>{t}</p>
                    ))}
                  </div>
                  <h4 className="mt-5 text-lg font-semibold text-foreground">Entering without a school</h4>
                  <div className="mt-2 space-y-3 text-lg leading-relaxed text-body">
                    {c.exams.map((t) => (
                      <p key={t.slice(0, 32)}>{t}</p>
                    ))}
                    {c.guide && (
                      <p>
                        There is more, with the deadlines, in my{" "}
                        <Link href={c.guide.href} className={link}>
                          {c.guide.label}
                        </Link>
                        .
                      </p>
                    )}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-faint">
                    Sources:{" "}
                    {c.sources.map((k, i) => (
                      <span key={k}>
                        {i > 0 && ", "}
                        <a href={GULF_SOURCES[k].href} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
                          {GULF_SOURCES[k].label}
                        </a>
                      </span>
                    ))}
                    .
                  </p>
                </section>
              );
            })}
          </div>
        </Section>

        <Section title="O Level or IGCSE?">
          <p className="text-lg leading-relaxed text-body">
            Cambridge does not offer O Level everywhere. In 2027 my three O Level subjects run only in its zones 3, 4 and 5, and from 2028 only in
            zone 4. If O Level is not offered where you live, take the matching IGCSE. I teach both in the same class. Your school or exam centre
            can tell you your zone.
          </p>
        </Section>

        <TrialBox from="online-classes:gulf" title="Try one class before you decide" body="Join a real class at your level, free, on your own clock, and see how it works." />

        <CityReviews />

        <Section title="Questions">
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

        <p className="mt-8 text-sm leading-relaxed text-faint">
          Rules and dates change. Always check the official page before you register.
        </p>
      </div>
    </MarketingShell>
  );
}
