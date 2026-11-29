import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { ExamDateList } from "@/components/study/ExamDates";
import { EXAM_PAPERS, EXAM_SERIES, type ExamPaper } from "@/lib/exam-dates";
import { formatDate } from "@/lib/time";
import { breadcrumbLd } from "@/lib/seo";
import { TIMETABLE_HUB, TIMETABLE_PAGES, TIMETABLE_SOURCE, codesText, dateLong, hubTimetableDescription, hubTimetableTitle, timetableHref } from "@/lib/exam-timetable";

const title = hubTimetableTitle();
const description = hubTimetableDescription();

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: TIMETABLE_HUB },
  openGraph: { title, description, url: TIMETABLE_HUB, type: "website", images: ["/opengraph-image"] },
};

const quiet =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const chip =
  "inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-semibold tabular-nums text-foreground transition-colors duration-150 hover:bg-card-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

const LEVEL: Record<ExamPaper["level"], string> = { AS: "AS Level", A2: "A2", O: "O Level and IGCSE" };
const pageOf = (p: ExamPaper) => TIMETABLE_PAGES.find((t) => t.papers.includes(p))!;
const monthOf = (date: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export default function ExamTimetableHub() {
  const first = EXAM_PAPERS[0];
  const last = EXAM_PAPERS.at(-1)!;
  const months = [...new Set(EXAM_PAPERS.map((p) => monthOf(p.date)))];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "Exam timetable", path: TIMETABLE_HUB }])} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Free tools", href: "/tools" }, { name: "Exam timetable" }]} />

        <header>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-foreground md:text-5xl">Exam dates, {EXAM_SERIES.name}</h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
            Accounting, Business and Economics at O Level, IGCSE, AS Level and A2: {EXAM_PAPERS.length} papers from {dateLong(first.date)} to {dateLong(last.date)}.
          </p>
          <p className="mt-4 text-xs tabular-nums text-faint">
            Prepared by Hamza Teaches. Checked against Cambridge&apos;s timetable on <time dateTime={EXAM_SERIES.checked}>{formatDate(EXAM_SERIES.checked)}</time>
          </p>
          <nav aria-label="Dates by subject" className="mt-6 flex flex-wrap gap-2">
            {TIMETABLE_PAGES.map((t) => (
              <Link key={t.slug} href={timetableHref(t)} aria-label={`${codesText(t)} ${t.subject} exam dates, ${EXAM_SERIES.name}`} className={chip}>
                {t.subject} {codesText(t)}
              </Link>
            ))}
          </nav>
        </header>

        {months.map((m) => (
          <Section key={m} title={m}>
            <ExamDateList
              papers={EXAM_PAPERS.filter((p) => monthOf(p.date) === m)}
              first={first}
              name={(p) => (
                <Link href={timetableHref(pageOf(p))} className="underline decoration-transparent underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                  {LEVEL[p.level]} {p.subject} Paper {p.paper}
                </Link>
              )}
            />
          </Section>
        ))}

        <Section title="Where these dates come from">
          <div className="max-w-[68ch] space-y-4 text-lg leading-relaxed text-body">
            <p>
              I copied these dates from Cambridge&apos;s final timetable for {EXAM_SERIES.name}, administrative zone 4, on {formatDate(EXAM_SERIES.checked)}. Zone 4 is the zone candidates in Pakistan sit. O Level and IGCSE share every date on this page.
            </p>
            <p>Cambridge can revise a final timetable, so check your statement of entry before the exam. If you sit in another zone, use Cambridge&apos;s timetable for your zone.</p>
            <p>
              <a href={TIMETABLE_SOURCE} target="_blank" rel="noopener" className={quiet}>
                Cambridge&apos;s zone 4 timetable for {EXAM_SERIES.name} (PDF)
              </a>
            </p>
          </div>
        </Section>

        <TrialBox from="exam-timetable" classes title="Marked your paper and lost marks you can't explain?" body="That is what I fix in class: the exact questions you keep dropping marks on, with the mark scheme open. Start with one free lesson." />

        <RelatedLinks
          chevron
          links={[
            { href: "/tools/exam-countdown", label: "Exam countdown: days to your paper" },
            { href: "/tools/revision-planner", label: "Revision planner" },
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/grade-thresholds", label: "Grade thresholds: the marks you need" },
            { href: "/past-papers/2027-changes", label: "2027 syllabus changes and which old papers still fit" },
            { href: "/private-candidates/pakistan", label: "Sitting as a private candidate in Pakistan" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
