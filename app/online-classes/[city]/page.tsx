import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { LEVEL_PAGES, levelPath } from "@/lib/subjects";
import { CITY_PAGES, cityPage } from "@/lib/city-pages";
import { GULF_CITY_PAGES, GULF_SOURCES, GULF_ZONES, gulfCityPage, localDay, type GulfCityPage } from "@/lib/gulf-pages";
import { breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { DEFAULT_SCHEDULE, LEVEL_LABEL, span, type LevelKey } from "@/lib/timetable";
import { COUNTRY_PAGES } from "@/lib/country-pages";
import { CityReviews } from "@/components/landing/CityReviews";
import { CitySchools } from "@/components/landing/CitySchools";
import { CITY_SUBJECT_PAGES } from "@/lib/city-subject-pages";

/** Every other city and country page, so each one is reachable from its siblings. */
function OtherPlaces({ current }: { current: string }) {
  const places = [
    ...CITY_PAGES.map((c) => ({ href: `/online-classes/${c.slug}`, name: c.city })),
    ...GULF_CITY_PAGES.map((c) => ({ href: `/online-classes/${c.slug}`, name: c.city })),
    ...COUNTRY_PAGES.map((c) => ({ href: `/online-classes/${c.slug}`, name: c.country })),
    { href: "/online-classes/pakistan", name: "all of Pakistan" },
  ].filter((x) => x.href !== `/online-classes/${current}`);
  return (
    <nav aria-labelledby="other-places-h" className="mt-12">
      <h2 id="other-places-h" className="text-lg font-semibold text-foreground">
        Classes for students in other cities and countries
      </h2>
      <p className="mt-3 text-base leading-relaxed text-body">
        {places.map((x, i) => (
          <span key={x.href}>
            {i > 0 && ", "}
            <Link href={x.href} className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">
              {x.name}
            </Link>
          </span>
        ))}
        .
      </p>
    </nav>
  );
}

/** The weekly blocks per level, from the standard timetable (same table as the online classes page). */
function blocks() {
  const order: LevelKey[] = ["A2", "O", "AS"];
  return order.map((level) => {
    const slots = DEFAULT_SCHEDULE.slots.filter((s) => s.level === level).sort((a, b) => a.start.localeCompare(b.start));
    return { level, from: slots[0]?.start ?? "", to: slots[slots.length - 1]?.end ?? "", subjects: slots.map((s) => s.subject) };
  });
}

export const dynamicParams = false;
export function generateStaticParams() {
  return [...CITY_PAGES, ...GULF_CITY_PAGES].map((c) => ({ city: c.slug }));
}

type Props = { params: Promise<{ city: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).city;
  const c = cityPage(slug) ?? gulfCityPage(slug);
  if (!c) return {};
  const url = `/online-classes/${c.slug}`;
  const title = cityPage(slug)?.seoTitle ?? `O Level and A Level Classes in ${c.city}`;
  return {
    title: fitTitle(title),
    description: c.description,
    alternates: { canonical: url },
    openGraph: { title, description: c.description, url, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description: c.description, images: ["/opengraph-image"] },
  };
}

export default async function CityClassesPage({ params }: Props) {
  const slug = (await params).city;
  const gulf = gulfCityPage(slug);
  if (gulf) return <GulfCity c={gulf} />;
  const c = cityPage(slug);
  if (!c) notFound();
  const subjects = CITY_SUBJECT_PAGES.filter((p) => p.city.slug === c.slug);
  const faq = [
    ...c.faq,
    {
      q: "How do I start?",
      a: "Book the free trial lesson. You join a real class at your level and get the fee for your subjects before you decide.",
    },
  ];
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: c.city, path: `/online-classes/${c.slug}` },
        ])}
      />
      <JsonLd data={faqLd(faq)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Online classes", href: "/online-classes" }, { name: c.city }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">{c.heading}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{c.intro}</p>

        <Section title="Class times" intro={<p>Monday to Friday, Pakistan time. Each subject is a 40 minute class.</p>}>
          <Table
            caption="Weekly class times"
            head={["Level", "Time", "Subjects"]}
            rows={blocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
        </Section>

        {c.local.map((l) => (
          <Section key={l.title} title={l.title}>
            <p className="text-lg leading-relaxed text-body">{l.body}</p>
          </Section>
        ))}

        <CitySchools c={c} />

        {subjects.length > 0 && (
          <Section title="Pick your subject">
            <ul className="space-y-3 text-lg leading-relaxed text-body">
              {subjects.map((p) => (
                <li key={p.path}>
                  <Link href={p.path} className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">
                    O Level and A Level {p.subject.subject} in {c.city}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Everything else">
          <p className="text-lg leading-relaxed text-body">
            What is included and the syllabuses covered are on the{" "}
            <Link href="/online-classes" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">online classes page</Link>. Entering without a school? Read the{" "}
            <Link href="/private-candidates/pakistan" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">private candidate guide</Link>. Checking your marks?
            Use the <Link href="/grade-thresholds" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">official grade thresholds</Link>.
          </p>
        </Section>

        <TrialBox from={`city:${c.slug}`} title="Try one class. Then decide." body="Join a real class at your level, free, and see how it works before you decide." />

        <CityReviews />

        <Section title="Questions">
          <FaqList items={faq} />
        </Section>

        <OtherPlaces current={c.slug} />

        <RelatedLinks max={12} links={[
            ...LEVEL_PAGES.map((p) => ({ href: levelPath(p.subjectSlug, p.slug), label: `${p.name} ${p.subjectSlug[0].toUpperCase()}${p.subjectSlug.slice(1)} tutor` })),
            { href: "/private-candidates/pakistan", label: "Private candidates in Pakistan: registration guide" },
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
          ]} />
      </div>
    </MarketingShell>
  );
}

/** A Gulf city: the day on the local clock first, then only what differs in that city. */
function GulfCity({ c }: { c: GulfCityPage }) {
  const zone = GULF_ZONES[c.zone];
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: "Gulf", path: "/online-classes/gulf" },
          { name: c.city, path: `/online-classes/${c.slug}` },
        ])}
      />
      <JsonLd data={faqLd(c.faq)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs
          trail={[
            { name: "Home", href: "/" },
            { name: "Online classes", href: "/online-classes" },
            { name: "Gulf", href: "/online-classes/gulf" },
            { name: c.city },
          ]}
        />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">{c.heading}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{c.intro}</p>

        <Section
          title={`The day's classes in ${c.city} time`}
          intro={<p>Monday to Friday, {c.clock} time. Each class is 40 minutes, and you join the three in your level&apos;s block.</p>}
        >
          <div className="space-y-4">
            {localDay(zone.behindPk).map((d) => (
              <div key={d.level} className="pc-surface rounded-tile px-5 py-4">
                <p className="font-semibold text-foreground">
                  {d.level} <span className="font-normal text-muted-foreground">· {d.time}</span>
                </p>
                <ul className="mt-3 space-y-1.5 text-base text-body">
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
        </Section>

        {c.local.map((l) => (
          <Section key={l.title} title={l.title}>
            <div className="space-y-4 text-lg leading-relaxed text-body">
              {l.body.map((para) => (
                <p key={para.slice(0, 32)}>{para}</p>
              ))}
            </div>
          </Section>
        ))}

        <Section title={`Questions from ${c.city}`}>
          <FaqList items={c.faq} />
        </Section>

        <TrialBox from={`city:${c.slug}`} title={c.trial.title} body={c.trial.body} />

        <CityReviews />

        <p className="mt-12 text-lg leading-relaxed text-body">
          How the classes work, for every Gulf country, is on the{" "}
          <Link href="/online-classes/gulf" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">page for Gulf students</Link>.
          {c.guide && (
            <>
              {" "}Entering without a school? Read the{" "}
              <Link href={c.guide.href} className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">{c.guide.label}</Link>.
            </>
          )}
        </p>

        <OtherPlaces current={c.slug} />

        <RelatedLinks links={[
          { href: "/past-papers", label: "Past papers with mark schemes" },
          { href: "/past-papers/topics", label: "Past paper questions by topic" },
          { href: "/syllabus", label: "Cambridge syllabus checklists" },
          { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
        ]} />

        <p className="mt-8 text-sm leading-relaxed text-faint">
          Sources:{" "}
          {c.sources.map((k, i) => (
            <span key={k}>
              {i > 0 && ", "}
              <a href={GULF_SOURCES[k].href} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground" rel="noopener">
                {GULF_SOURCES[k].label}
              </a>
            </span>
          ))}
          . Rules and dates change: always confirm on the official page.
        </p>
      </div>
    </MarketingShell>
  );
}
