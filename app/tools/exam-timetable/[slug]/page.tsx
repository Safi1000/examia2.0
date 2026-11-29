import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks, type RelatedLink } from "@/components/study/RelatedLinks";
import { ExamDateList } from "@/components/study/ExamDates";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { formatDate } from "@/lib/time";
import { breadcrumbLd } from "@/lib/seo";
import { hasTopical } from "@/lib/topical";
import { paperNumbers } from "@/lib/past-papers";
import { paperNumberHref } from "@/lib/paper-number";
import { STAGES, hasStages, stageHref, stageName } from "@/lib/stage";
import {
  TIMETABLE_HUB,
  TIMETABLE_PAGES,
  TIMETABLE_SOURCE,
  codesText,
  componentCodes,
  dateLong,
  timetableBySlug,
  timetableDescription,
  timetableHref,
  timetableTitle,
} from "@/lib/exam-timetable";

export const dynamicParams = false;
export function generateStaticParams() {
  return TIMETABLE_PAGES.map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = timetableBySlug((await params).slug);
  if (!p) return {};
  const title = timetableTitle(p);
  const description = timetableDescription(p);
  const url = timetableHref(p);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
  };
}

const quiet =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const chip =
  "inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-semibold tabular-nums text-foreground transition-colors duration-150 hover:bg-card-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default async function ExamTimetablePage({ params }: Props) {
  const p = timetableBySlug((await params).slug);
  if (!p) notFound();
  const url = timetableHref(p);
  const codes = codesText(p);
  const first = p.papers[0];
  const last = p.papers.at(-1)!;
  // The variant digits on this timetable ("12", "22"), for the note on which zone sits them.
  const variants = [...new Set(p.papers.flatMap((x) => componentCodes(x).map((c) => c.split("/")[1])))].sort();
  // A paper number page is offered only where the code sat in this series is the code of the past papers.
  const practise = (num: number) =>
    p.practice
      .filter((s) => p.codes.includes(s.code) && paperNumbers(s.code).some((n) => n.num === String(num)))
      .map((s) => ({ href: paperNumberHref(s.slug, String(num)), label: `${s.code} Paper ${num} past papers` }));
  const replaced = p.practice.filter((s) => !p.codes.includes(s.code));
  const changed = p.practice.some((s) => s.next || s.revised);

  const links: RelatedLink[] = [
    ...p.practice.flatMap((s) => (hasStages(s) ? STAGES.map((x) => ({ href: stageHref(s.slug, x), label: `${stageName(s, x)} past papers` })) : [])),
    ...p.practice.map((s) => ({ href: `/past-papers/${s.slug}`, label: replaced.includes(s) ? `${s.name} past papers, the closest practice for ${s.next!.code}` : `${s.name} past papers` })),
    ...p.practice.filter((s) => hasTopical(s.code)).map((s) => ({ href: `/past-papers/${s.slug}/most-repeated-topics`, label: `${s.code} most repeated topics` })),
    ...p.codes.flatMap((c) => syllabusLinks(c, ["papers", "topical", "tuition", "report", "sheet", "diagrams", "tool"])),
    ...(changed ? [{ href: "/past-papers/2027-changes", label: "2027 syllabus changes and which old papers still fit" }] : []),
    { href: "/private-candidates/pakistan", label: "Sitting as a private candidate in Pakistan" },
    { href: "/tools/revision-planner", label: "Revision planner" },
  ];

  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "Exam timetable", path: TIMETABLE_HUB }, { name: `${codes} ${p.subject}`, path: url }])} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Free tools", href: "/tools" }, { name: "Exam timetable", href: TIMETABLE_HUB }, { name: `${codes} ${p.subject}` }]} />

        <header>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-foreground md:text-5xl">
            <span className="tabular-nums">{codes}</span> exam dates, {EXAM_SERIES.name}
          </h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
            {p.level} {p.subject} has {p.papers.length} papers in {EXAM_SERIES.name}. The first is on {dateLong(first.date)} and the last on {dateLong(last.date)}.
          </p>
          <p className="mt-4 text-xs tabular-nums text-faint">
            Prepared by Hamza Teaches. Checked against Cambridge&apos;s timetable on <time dateTime={EXAM_SERIES.checked}>{formatDate(EXAM_SERIES.checked)}</time>
          </p>
        </header>

        {p.groups.map((g) => (
          <Section
            key={g.label || "all"}
            title={g.label ? `${g.label} ${p.subject}: ${g.papers.map((x) => `Paper ${x.paper}`).join(" and ")}` : "The papers in date order"}
            intro={g.papers.length === 2 ? `${g.spanDays} days between Paper ${g.papers[0].paper} and Paper ${g.papers[1].paper}.` : undefined}
          >
            <ExamDateList
              papers={g.papers}
              first={first}
              name={(x) => `Paper ${x.paper}`}
              extra={(x) =>
                practise(x.paper).map((l) => (
                  <Link key={l.href} href={l.href} className={quiet}>
                    {l.label}
                  </Link>
                ))
              }
            />
          </Section>
        ))}

        <p className="mt-10 text-base">
          <Link href={`/tools/exam-countdown?s=${p.codes[0]}&d=${first.date}`} className={quiet}>
            Count the days to your first paper
          </Link>
        </p>

        <Section title="Where these dates come from">
          <div className="max-w-[68ch] space-y-4 text-lg leading-relaxed text-body">
            <p>
              I copied these dates from Cambridge&apos;s final timetable for {EXAM_SERIES.name}, administrative zone 4, on {formatDate(EXAM_SERIES.checked)}. Zone 4 is the zone candidates in Pakistan sit: the papers numbered{" "}
              {variants.length > 1 ? `${variants.slice(0, -1).join(", ")} and ${variants.at(-1)}` : variants[0]}.
            </p>
            <p>Cambridge can revise a final timetable, so check your statement of entry before the exam. If you sit in another zone, use Cambridge&apos;s timetable for your zone.</p>
            <p>
              <a href={TIMETABLE_SOURCE} target="_blank" rel="noopener" className={quiet}>
                Cambridge&apos;s zone 4 timetable for {EXAM_SERIES.name} (PDF)
              </a>
            </p>
          </div>
        </Section>

        <TrialBox
          from={`exam-timetable:${p.codes[0]}`}
          classes
          subject={p.subject}
          level={p.level === "AS and A Level" ? "AS Level" : "O Level / IGCSE"}
          title="Marked your paper and lost marks you can't explain?"
          body={`That is what I fix in class: the exact ${p.subject} questions you keep dropping marks on, with the mark scheme open. Start with one free lesson.`}
        />

        <Section title="Other subjects">
          <p className="flex flex-wrap gap-2">
            {TIMETABLE_PAGES.filter((o) => o.slug !== p.slug).map((o) => (
              <Link key={o.slug} href={timetableHref(o)} aria-label={`${codesText(o)} ${o.subject} exam dates, ${EXAM_SERIES.name}`} className={chip}>
                {o.level === "AS and A Level" ? "A Level" : "O Level and IGCSE"} {o.subject}
              </Link>
            ))}
            <Link href={TIMETABLE_HUB} className={chip}>
              Every date in one list
            </Link>
          </p>
        </Section>

        <RelatedLinks chevron links={links} max={9} />
      </div>
    </MarketingShell>
  );
}
