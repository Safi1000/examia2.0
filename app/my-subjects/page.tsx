import type { Metadata } from "next";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { MySubjects, type SubjectCard } from "@/components/study/MySubjects";
import { syllabusLinks } from "@/components/study/RelatedLinks";
import { dateLong, timetableForCode } from "@/lib/exam-timetable";
import { MY_SUBJECTS } from "@/lib/my-subjects-list";
import { PAST_PAPER_SYLLABI, cieCode, paperHref, papersFor } from "@/lib/past-papers";
import { SYLLABI } from "@/lib/syllabus";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import "@/components/landing/public-calm.css";

/** One visitor's own subjects, read from their device. Nothing here is content for a search engine. */
export const metadata: Metadata = {
  title: "My subjects | Hamza Teaches",
  description: "The subjects you study, with your next paper, topics and marks in one place.",
  alternates: { canonical: "/my-subjects" },
  robots: { index: false, follow: true },
};

/** Enough papers to always have one left, and no more to download. */
const NEXT = 16;

function card(code: string): SubjectCard {
  const s = MY_SUBJECTS.find((x) => x.code === code)!;
  const library = PAST_PAPER_SYLLABI.find((x) => x.code === code && x.slug === s.papers && x.subject === s.subject && x.level === s.level);
  // The build stops here if the menu's small list and the real pages ever part.
  if (!library || !THRESHOLD_PAGES.some((t) => t.slug === s.marks && t.code === code) || !SYLLABI.some((x) => x.slug === s.syllabus)) throw new Error(`lib/my-subjects-list.ts does not match the pages for ${code}`);
  const link = (href: string, label: string) => ({ href, label });
  const NAMES: Array<[RegExp, string]> = [
    [/^\/past-papers\/[^/]+$/, "Past papers"],
    [/\/topics$/, "Questions by topic"],
    [/^\/grade-thresholds\//, "Marks needed"],
    [/^\/syllabus\//, "Syllabus checklist"],
    [/^\/tools\/formula-sheet\//, "Formula sheet"],
    [/^\/tools\/economics-diagrams\//, "Diagrams"],
  ];
  const links = syllabusLinks(code, ["tuition", "report", "tool"]);
  return {
    code,
    exams: (timetableForCode(code)?.groups ?? []).map((g) => ({ label: g.label, date: g.papers[0].date, words: dateLong(g.papers[0].date) })),
    // Variant 2 is the one Pakistan sits, and the only one in every series.
    next: papersFor(code)
      .filter((p) => p.pv.endsWith("2") && p.ms)
      .slice(0, NEXT)
      .map((p) => ({ key: p.key, num: p.num, code: cieCode(p), href: paperHref(s.papers, p) })),
    links: NAMES.flatMap(([is, label]) => links.filter((l) => is.test(l.href)).map((l) => link(l.href, label))),
  };
}

export default function MySubjectsPage() {
  return (
    <MarketingShell>
      <div className="public-calm mx-auto max-w-2xl px-5 pb-24 pt-10 md:pt-16">
        <h1 className="text-4xl font-bold tracking-tight text-ink md:text-5xl">My subjects</h1>
        <MySubjects cards={MY_SUBJECTS.map((s) => card(s.code))} />
      </div>
    </MarketingShell>
  );
}
