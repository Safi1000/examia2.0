import type { Metadata } from "next";
import { EXAM_SERIES } from "@/lib/exam-dates";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section } from "@/components/study/StudyBits";
import { WaitlistBox } from "@/components/tools/WaitlistBox";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import { YEAR_RANGE } from "@/lib/past-papers";
import "@/components/landing/public-calm.css";

const title = "Free Tools for Accounting, Business and Economics";
const description =
  "Free tools for O Level, IGCSE and A Level: grade predictor, grade thresholds, and ratio, break-even, elasticity, depreciation and investment calculators.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/tools" },
  openGraph: { title, description, url: "/tools", type: "website", images: ["/opengraph-image"] },
};

const GROUPS: Array<{ title: string; tools: Array<{ href: string; name: string; what: string }> }> = [
  {
    title: "Plan and track",
    tools: [
      { href: "/syllabus", name: "Syllabus checklists", what: "The full Cambridge syllabus for your subject. Mark what you know, see your weak topics." },
      { href: "/tools/exam-countdown", name: "Exam countdown", what: "Days to your paper and the weekly pace that gets the syllabus done. Share it with your class." },
      { href: "/tools/exam-timetable", name: "Exam dates", what: `Every Accounting, Business and Economics paper for ${EXAM_SERIES.name}, in date order.` },
      { href: "/tools/revision-planner", name: "Revision planner", what: "A plan for each week up to your exam, weak topics first." },
      { href: "/tools/formula-sheet", name: "Formula sheets", what: "Every formula for your syllabus code on one page. Free to print." },
      { href: "/past-papers", name: "Past papers", what: `Every paper from ${YEAR_RANGE} with mark schemes, inserts, examiner reports and thresholds.` },
    ],
  },
  {
    title: "Grades",
    tools: [
      { href: "/tools/grade-predictor", name: "Grade predictor", what: "Enter your mock marks, see the grade Cambridge would have given." },
      { href: "/grade-thresholds", name: "Grade thresholds", what: "Official minimum marks for every grade, every variant, June 2024 to June 2026." },
    ],
  },
  {
    title: "Accounting",
    tools: [
      { href: "/tools/ratio-calculator", name: "Ratio calculator", what: "Every IGCSE and O Level ratio with Cambridge's formulas and what each answer means." },
      { href: "/tools/depreciation-calculator", name: "Depreciation calculator", what: "Straight line and reducing balance, year by year." },
    ],
  },
  {
    title: "Business",
    tools: [
      { href: "/tools/break-even-calculator", name: "Break-even calculator", what: "Break-even output, contribution and margin of safety." },
      { href: "/tools/investment-appraisal-calculator", name: "Investment appraisal", what: "Payback, ARR and NPV for A Level Business." },
    ],
  },
  {
    title: "Economics",
    tools: [
      { href: "/tools/economics-diagrams", name: "Economics diagrams", what: "Every diagram for IGCSE, O Level, AS and A Level, with how to draw it." },
      { href: "/tools/elasticity-calculator", name: "Elasticity calculator", what: "PED, YED and XED with the working and what the number means." },
    ],
  },
];

export default function ToolsHub() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }])} />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Free tools" }]} />
        <h1 className="mt-8 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">
          Free tools for Accounting, Business and Economics
        </h1>
        <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
          Built for O Level, IGCSE and A Level students. Each one shows the working the way the mark scheme expects it.
        </p>
        {GROUPS.map((g) => (
          <Section key={g.title} title={g.title}>
            <ul className="pc-surface divide-y divide-hairline overflow-hidden rounded-card">
              {g.tools.map((t) => (
                <li key={t.href}>
                  <Link prefetch={false}
                    href={t.href}
                    className="row-link group flex min-h-16 items-center gap-4 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold text-foreground">{t.name}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{t.what}</span>
                    </span>
                    <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m8 5 5 5-5 5" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ))}
        <RelatedLinks
          links={[
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/past-papers/search", label: "Search inside past papers" },
            { href: "/blog", label: "The Exam Room: exam technique and topic guides" },
          ]}
        />
        <WaitlistBox source="/tools" />
      </div>
    </MarketingShell>
  );
}
