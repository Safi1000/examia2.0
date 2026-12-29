import type { Metadata } from "next";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, QuietClassLine } from "@/components/study/StudyBits";
import { ToolsBySubject, type ToolGroup } from "@/components/tools/ToolsBySubject";
import { WaitlistBox } from "@/components/tools/WaitlistBox";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import { SESSIONS } from "@/lib/grade-thresholds";
import { MY_SUBJECTS } from "@/lib/my-subjects-list";
import { YEAR_RANGE } from "@/lib/past-papers";
import { timetableForCode, timetableHref } from "@/lib/exam-timetable";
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

/** The same tool's own page for each syllabus, from the lists that build those pages, so a link shows only when its page exists. */
const own = (is: RegExp) => Object.fromEntries(MY_SUBJECTS.flatMap((s) => syllabusLinks(s.code, ["tuition"]).filter((l) => is.test(l.href)).map((l) => [s.code, l.href])));

const GROUPS: ToolGroup[] = [
  {
    title: "Plan and track",
    tools: [
      { href: "/syllabus", name: "Syllabus checklists", what: "The full Cambridge syllabus for your subject. Mark what you know, see your weak topics.", own: own(/^\/syllabus\//) },
      { href: "/tools/exam-countdown", name: "Exam countdown", what: "Days to your paper and the weekly pace that gets the syllabus done. Share it with your class." },
      { href: "/tools/exam-timetable", name: "Exam dates", what: `Every Accounting, Business and Economics paper for ${EXAM_SERIES.name}, in date order.`, own: Object.fromEntries(MY_SUBJECTS.flatMap((s) => { const p = timetableForCode(s.code); return p ? [[s.code, timetableHref(p)]] : []; })) },
      { href: "/tools/revision-planner", name: "Revision planner", what: "A plan for each week up to your exam, weak topics first." },
      { href: "/tools/formula-sheet", name: "Formula sheets", what: "Every formula for your syllabus code on one page. Free to print.", own: own(/^\/tools\/formula-sheet\//) },
      { href: "/past-papers", name: "Past papers", what: `Every paper from ${YEAR_RANGE} with mark schemes, inserts, examiner reports and thresholds.`, own: own(/^\/past-papers\/[^/]+$/) },
      { href: "/past-papers/2027-mocks", name: "2027 Paper 1 mocks", what: "Four practice papers for Accounting and Economics. Each has 40 questions, the new 2027 length, with a reason for every answer." },
      { href: "/key-terms", name: "Key terms", what: "Check a definition, follow a worked example and test yourself before opening the answer." },
      { href: "/past-papers/topics", name: "Questions by topic", what: "Real past paper questions, sorted by syllabus topic.", own: own(/\/topics$/) },
    ],
  },
  {
    title: "Grades",
    tools: [
      { href: "/tools/grade-predictor", name: "Grade predictor", what: "Enter your mock marks, see the grade Cambridge would have given." },
      { href: "/grade-thresholds", name: "Grade thresholds", what: `Official minimum marks for every grade, every variant, ${SESSIONS[SESSIONS.length - 1]} to ${SESSIONS[0]}.`, own: own(/^\/grade-thresholds\//) },
      { href: "/tools/past-paper-mcq", name: "Past paper MCQ checker", what: "Tap your multiple choice answers and see which are right." },
    ],
  },
  {
    title: "Accounting",
    tools: [
      { href: "/tools/accounting-formats", name: "Accounting formats", what: "Every layout for IGCSE 0452 and O Level 7707, with figures that add up. Free to print." },
      { href: "/tools/ratio-calculator", name: "Ratio calculator", what: "Every IGCSE and O Level ratio with Cambridge's formulas and what each answer means." },
      { href: "/tools/depreciation-calculator", name: "Depreciation calculator", what: "Straight line and reducing balance, year by year." },
    ],
  },
  {
    title: "Business",
    tools: [
      { href: "/tools/break-even-calculator", name: "Break even calculator", what: "Break even output, contribution and margin of safety." },
      { href: "/tools/investment-appraisal-calculator", name: "Investment appraisal", what: "Payback, ARR and NPV for A Level Business." },
    ],
  },
  {
    title: "Economics",
    tools: [
      { href: "/tools/economics-diagrams", name: "Economics diagrams", what: "Every diagram for IGCSE, O Level, AS and A Level, with how to draw it.", own: own(/^\/tools\/economics-diagrams\//) },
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
        <ToolsBySubject groups={GROUPS} />
        <QuietClassLine />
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
