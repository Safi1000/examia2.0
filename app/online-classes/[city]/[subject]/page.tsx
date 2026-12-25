import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/landing/BookingModal";
import { CityReviews } from "@/components/landing/CityReviews";
import { CitySchools } from "@/components/landing/CitySchools";
import { FaqList, MarketingShell } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { CITY_EXTRA, CITY_SUBJECT_PAGES, citySubjectPage, citySubjectPath, citySubjectServiceLd } from "@/lib/city-subject-pages";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { TIMETABLE_HUB, TIMETABLE_PAGES, dateLong, timetableHref } from "@/lib/exam-timetable";
import { EXAMINER_REPORTS_HUB, reportHref, reportSeriesLabel, reportsFor } from "@/lib/examiner-reports";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { SYLLABUS_CHANGES_2027 } from "@/lib/syllabus-changes-2027";
import { SHOTS } from "@/lib/reviews";
import { PERSON_ID, SITE_URL, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { LEVEL_PAGES, levelPath, levelSlugFor, tuitionPath } from "@/lib/subjects";
import { SYLLABI } from "@/lib/syllabus";
import { RECORDING_HOURS, classDaysWords, daysAWeekWords, nextClassWords, weeklyTime, type LevelKey } from "@/lib/timetable";

/**
 * One subject in one city (/online-classes/karachi/economics). Assembled from
 * facts the site already states: the subject's levels and codes
 * (lib/subjects.ts), its class times (lib/timetable.ts) and the city's own
 * facts (lib/city-pages.ts). Only the line under the heading is written here
 * (lib/city-subject-pages.ts).
 */
export const dynamicParams = false;
export function generateStaticParams() {
  return CITY_SUBJECT_PAGES.map((p) => ({ city: p.city.slug, subject: p.subject.slug }));
}

type Props = { params: Promise<{ city: string; subject: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, subject } = await params;
  const p = citySubjectPage(city, subject);
  if (!p) return {};
  return {
    title: fitTitle(p.seoTitle),
    description: p.description,
    alternates: { canonical: p.path },
    openGraph: { title: p.seoTitle, description: p.description, url: p.path, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title: p.seoTitle, description: p.description, images: ["/opengraph-image"] },
  };
}

const gold =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-7 text-base font-semibold text-on-brand transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto";
const quietLink =
  "font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";
const row =
  "flex min-h-12 items-center py-3 text-base font-semibold text-foreground transition-colors duration-150 hover:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** "O Level" and "A Level" never break across two lines. */
const keep = (t: string) => t.replace(/\b(O|A|AS) Level/g, "$1 Level");

/** This subject's weekly class at each level, from the timetable. No time: no weekly class at the moment. */
function weekFor(subject: string) {
  const order: Array<[LevelKey, string]> = [["O", "O Level / IGCSE"], ["AS", "AS Level"], ["A2", "A2 Level"]];
  return order.map(([level, label]) => ({ level: label, time: weeklyTime(level, subject) }));
}

export default async function CitySubjectPage({ params }: Props) {
  const { city: citySlug, subject: subjectSlug } = await params;
  const p = citySubjectPage(citySlug, subjectSlug);
  if (!p) notFound();
  const { city: c, subject: s } = p;
  const name = s.subject;
  const syllabi = SYLLABI.filter((x) => x.subject === name);
  // "O Level 7081 (was 7115), IGCSE 0264 (was 0450) and AS and A Level 9609"
  const codes = syllabi
    .map((x) => `${x.name.replace(` ${name}`, "")}${x.replaces ? ` (was ${x.replaces})` : ""}`)
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");
  const week = weekFor(name);
  const times = week.filter((w) => w.time).map((w) => `${w.level} ${w.time}`).join(", ");
  const without = week.filter((w) => !w.time).map((w) => w.level);
  const shots = (s.reviewShots ?? []).map((src) => SHOTS.find((x) => x.src === src)).filter((x) => !!x);

  const faq = [
    p.inPerson
      ? {
          q: `Can I take ${name} in person in Rawalpindi or Islamabad?`,
          a: "Yes. I teach in person in Rawalpindi and Islamabad, and live online too. Message me on WhatsApp for the in person days and times.",
        }
      : {
          q: `Do you teach ${name} in person in ${c.city}?`,
          a: `No. My ${name} classes for ${c.city} students are live online on Google Meet, with cameras on, so you can stop me and ask anything. Every class is recorded and the recording stays open for ${RECORDING_HOURS} hours.`,
        },
    {
      q: `Which ${name} syllabuses do you teach?`,
      a: `Cambridge ${codes}, and Pearson Edexcel too. If you are on Edexcel, send me your specification on WhatsApp before the trial.`,
    },
    {
      q: `When are the ${name} classes?`,
      a: `${classDaysWords()}, Pakistan time: ${times}. Each class is 40 minutes.${without.length ? ` For ${without.join(" and ")}, message me for the next ${name} class.` : ""}`,
    },
    {
      q: "Can I join as a private candidate?",
      a: "Yes. The classes are the same whether you sit through a school or enter as a private candidate. Private entries in Pakistan go through the British Council, and my private candidate guide explains each step.",
    },
    ...(s.faq ?? []),
    {
      q: "How much are the classes?",
      a: "Fees depend on your level and how many subjects you take. Book the free trial lesson or message me on WhatsApp and you get the exact fee for your subjects.",
    },
    {
      q: "How do I start?",
      a: `Book the free trial lesson. You join a real ${name} class at your level and see how it works before you decide.`,
    },
  ];

  const extra = CITY_EXTRA[c.slug];
  // Newest examiner report for each of this subject's syllabuses that has one, three mistakes each.
  const reports = syllabi.flatMap((x) => {
    const pp = PAST_PAPER_SYLLABI.find((y) => y.code === x.code) ?? PAST_PAPER_SYLLABI.find((y) => y.next?.code === x.code);
    const r = pp ? reportsFor(pp.code)[0] : undefined;
    if (!r) return [];
    const mistakes = r.papers.flatMap((sec) => sec.mistakes.slice(0, 1)).slice(0, 3);
    return mistakes.length ? [{ href: reportHref(r), label: `${x.name}, ${reportSeriesLabel(r.series)}`, mistakes }] : [];
  });
  const dates = TIMETABLE_PAGES.filter((t) => t.subject === name).map((t) => ({
    href: timetableHref(t),
    name: t.name,
    papers: t.papers.map((x) => ({
      label: `${t.groups.length > 1 ? `${x.level === "AS" ? "AS" : "A2"} ` : ""}Paper ${x.paper}${x.multipleChoice ? ", multiple choice" : ""}`,
      date: dateLong(x.date, false),
    })),
  }));
  const changes = SYLLABUS_CHANGES_2027.find((x) => x.subject === name);

  const sameCity = CITY_SUBJECT_PAGES.filter((x) => x.city.slug === c.slug && x.subject.slug !== s.slug);
  const sameSubject = CITY_SUBJECT_PAGES.filter((x) => x.subject.slug === s.slug && x.city.slug !== c.slug);
  const cityPath = `/online-classes/${c.slug}`;

  return (
    <MarketingShell heroCta>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Online classes", path: "/online-classes" },
          { name: c.city, path: cityPath },
          { name, path: p.path },
        ])}
      />
      <JsonLd data={citySubjectServiceLd(p, SITE_URL, PERSON_ID)} />
      <JsonLd data={faqLd(faq)} />

      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs
          trail={[
            { name: "Home", href: "/" },
            { name: "Online classes", href: "/online-classes" },
            { name: c.city, href: cityPath },
            { name },
          ]}
        />

        <h1 className="mt-8 max-w-[24ch] text-balance text-title leading-[1.1] sm:text-title-lg">{keep(p.heading)}</h1>
        <p className="mt-5 max-w-[56ch] text-pretty text-lg leading-relaxed text-muted-foreground">{keep(p.intro)}</p>
        <div data-hero-cta className="mt-8">
          <BookButton from={`city:${c.slug}:${s.slug}`} subject={name} className={gold}>
            Book your free trial lesson
          </BookButton>
        </div>

        <section aria-labelledby="in-short-h" className="pc-surface mt-8! rounded-tile p-5 md:p-6">
          <h2 id="in-short-h" className="text-sm font-semibold text-ink">
            In short
          </h2>
          <p className="mt-2 text-base leading-relaxed text-body">Cambridge {keep(codes)}, and Pearson Edexcel too.</p>
          <dl className="mt-3">
            {week.map((w) => (
              <div key={w.level} className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-base font-semibold text-foreground">{w.level}</dt>
                <dd className="text-right text-base tabular-nums text-body">{w.time ?? nextClassWords(name)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {classDaysWords()}, Pakistan time.{" "}
            {p.inPerson ? "These are the live online class times." : `Live on Google Meet, from anywhere in ${c.city}.`}
          </p>
        </section>
        {p.inPerson && (
          <p className="mt-5 max-w-[60ch] text-base leading-relaxed text-body">
            In person classes run in Rawalpindi and Islamabad. Message me on WhatsApp for the in person
            days and times for {name}.
          </p>
        )}

        <Section title={`What I teach in ${name}`} intro={<p>{s.intro}</p>}>
          <ol className="space-y-7">
            {s.levels.map((l, i) => {
              // AS and A2 share one level page: link it once, under the last level that uses it.
              const slug = levelSlugFor(l.level);
              const last = s.levels.findLastIndex((x) => levelSlugFor(x.level) === slug) === i;
              const lp = last ? LEVEL_PAGES.find((x) => x.subjectSlug === s.slug && x.slug === slug) : undefined;
              return (
                <li key={l.level}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-xl font-bold text-ink">
                      {l.level}: {l.title.toLowerCase()}
                    </h3>
                    <span className="text-sm tabular-nums text-faint">Cambridge {l.codes}</span>
                  </div>
                  <p className="mt-2 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">{l.body}</p>
                  {lp && (
                    <p className="mt-3 text-base">
                      <Link href={levelPath(lp.subjectSlug, lp.slug)} className={quietLink}>
                        {keep(lp.h1)}
                      </Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-8 text-base leading-relaxed text-body">
            The full topic list for every level is on my{" "}
            <Link href={tuitionPath(s.slug)} className={quietLink}>
              {name} classes page
            </Link>
            .
          </p>
        </Section>

        {c.local.map((l) => (
          <Section key={l.title} title={l.title}>
            <p className="text-lg leading-relaxed text-body">{l.body}</p>
          </Section>
        ))}

        <CitySchools c={c} />

        {extra === "mistakes" && reports.length > 0 && (
          <Section title={`Where ${name} marks are lost`} intro={<p>From Cambridge&apos;s own examiner reports, in plain words.</p>}>
            <div className="space-y-8">
              {reports.map((r) => (
                <div key={r.href}>
                  <h3 className="text-xl font-bold text-ink">{r.label}</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body marker:text-faint">
                    {r.mistakes.map((m) => (
                      <li key={m} className="pl-1">
                        {m}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-base">
                    <Link href={r.href} className={quietLink}>
                      Read the full report in plain words
                    </Link>
                  </p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {extra === "dates" && dates.length > 0 && (
          <Section title={`${name} exam dates, ${EXAM_SERIES.name.replace("/", " / ")}`} intro={<p>From the {EXAM_SERIES.source}.</p>}>
            <div className="space-y-8">
              {dates.map((d) => (
                <div key={d.href}>
                  <h3 className="text-xl font-bold text-ink">{keep(d.name)}</h3>
                  <dl className="mt-3">
                    {d.papers.map((x) => (
                      <div key={x.label} className="flex items-baseline justify-between gap-4 py-1.5">
                        <dt className="text-base text-body">{x.label}</dt>
                        <dd className="text-base tabular-nums text-foreground">{x.date}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-3 text-base">
                    <Link href={d.href} className={quietLink}>
                      Full dates and times
                    </Link>
                  </p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {extra === "changes" && changes && (
          <Section title={`What changes in O Level and IGCSE ${name} for 2027`}>
            <ul className="space-y-4 text-lg leading-relaxed text-body">
              {changes.courses.map((k) => (
                <li key={k.code}>
                  <span className="font-semibold text-foreground">
                    {k.level} {k.code}.
                  </span>{" "}
                  {k.summary}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-base">
              <Link href="/past-papers/2027-changes" className={quietLink}>
                Every 2027 change, and which past papers still work
              </Link>
            </p>
          </Section>
        )}

        <p className="mt-10 max-w-[60ch] text-base leading-relaxed text-body">
          {extra !== "mistakes" && (
            <>
              See where {name} marks are lost in the{" "}
              <Link href={EXAMINER_REPORTS_HUB} className={quietLink}>
                examiner reports in plain words
              </Link>
              .{" "}
            </>
          )}
          {extra !== "dates" && (
            <>
              Check the{" "}
              <Link href={TIMETABLE_HUB} className={quietLink}>
                {EXAM_SERIES.name.replace("/", " / ")} exam dates
              </Link>
              .{" "}
            </>
          )}
          {extra !== "changes" && (
            <>
              Sitting O Level or IGCSE in 2027? Read{" "}
              <Link href="/past-papers/2027-changes" className={quietLink}>
                what changes in the syllabus
              </Link>
              .
            </>
          )}
        </p>

        <Section title="What you get">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body marker:text-faint">
            <li className="pl-1">Live {name} classes {daysAWeekWords()}, the full syllabus plus past papers.</li>
            <li className="pl-1">A recording of every class, open for {RECORDING_HOURS} hours.</li>
            <li className="pl-1">Weekly tests made and marked by me, with written feedback on the exact mistakes that cost you marks.</li>
            <li className="pl-1">A dedicated past paper window in March and April, before the May / June exams.</li>
            <li className="pl-1">Your notes, tests and marks in one place, in your own student portal.</li>
            <li className="pl-1">A direct line to me for questions between classes.</li>
          </ul>
        </Section>

        <TrialBox
          from={`city:${c.slug}:${s.slug}:box`}
          subject={name}
          title="Try one class. Then decide."
          body={`Join a real ${name} class at your level, free, and see how lessons and tests work before you decide.`}
        />

        {shots.length > 0 ? (
          <Section title={`From my ${name} students`}>
            <ul className="grid grid-cols-2 gap-4 sm:max-w-[560px]">
              {shots.map((x) => (
                <li key={x.src}>
                  <figure className="pc-surface overflow-hidden rounded-card">
                    <a
                      href={x.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${x.name}'s message full size`}
                      className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
                    >
                      <Image src={x.src} alt={x.alt} width={900} height={1524} sizes="(max-width: 640px) 45vw, 270px" className="h-auto w-full" />
                    </a>
                    <figcaption className="flex flex-col gap-0.5 px-4 py-3">
                      <span className="text-sm font-semibold text-ink">{x.name}</span>
                      <span className="text-xs text-faint">{x.meta}</span>
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </Section>
        ) : (
          <CityReviews />
        )}

        <Section title={`Free ${name} resources`} intro={<p>Everything here is free to use, with or without my classes.</p>}>
          <div className="space-y-10">
            {syllabi.map((x) => (
              <nav key={x.code} aria-label={`${x.name} resources`}>
                <h3 className="text-sm font-semibold text-muted-foreground">{x.name}</h3>
                <ul className="mt-2">
                  {syllabusLinks(x.code).map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={row}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </Section>

        <Section title="Questions">
          <FaqList items={faq} />
        </Section>

        <nav aria-labelledby="more-classes-h" className="mt-12">
          <h2 id="more-classes-h" className="text-lg font-semibold text-foreground">
            Other subjects and cities
          </h2>
          <p className="mt-3 text-base leading-relaxed text-body">
            {[
              ...sameCity.map((x) => ({ href: x.path, label: `${x.subject.subject} in ${c.city}` })),
              ...sameSubject.map((x) => ({ href: citySubjectPath(x.city.slug, x.subject.slug), label: `${name} in ${x.city.city}` })),
              { href: cityPath, label: `All classes for ${c.city}` },
              { href: "/online-classes/pakistan", label: "Classes across Pakistan" },
            ].map((x, i) => (
              <span key={x.href}>
                {i > 0 && ", "}
                <Link href={x.href} className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">
                  {x.label}
                </Link>
              </span>
            ))}
            .
          </p>
        </nav>

        <RelatedLinks
          links={[
            { href: "/private-candidates/pakistan", label: "Private candidates in Pakistan: registration guide" },
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
