import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import { Section, QuietClassLine } from "@/components/study/StudyBits";
import { PastPapersNav } from "@/components/past-papers/Bits";
import { PRIVATE_LINKS, RESULTS_LINK, RelatedLinks } from "@/components/study/RelatedLinks";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { MineDot } from "@/components/past-papers/MineDot";
import { ContinueStrip } from "@/components/past-papers/ContinueStrip";
import { YEAR_RANGE, PAPER_LEVELS, PAST_PAPER_SYLLABI, changeNote } from "@/lib/past-papers";
import { breadcrumbLd, faqLd } from "@/lib/seo";
import "@/components/landing/public-calm.css";

const title = `Past Papers ${YEAR_RANGE}: O Level, IGCSE and A Level`;
const description =
  `Every O Level, IGCSE and A Level Accounting, Business and Economics past paper, ${YEAR_RANGE}, with mark schemes. Practise timed, MCQs marked instantly.`;

export const metadata: Metadata = {
  title: "IGCSE, O/A Level Accounting, Business, Economics Past Papers",
  description,
  alternates: { canonical: "/past-papers" },
  openGraph: { title, description, url: "/past-papers", type: "website", images: ["/opengraph-image"] },
};

const SUBJECTS = ["Accounting", "Economics", "Business"] as const;

export default function PastPapersHub() {
  const faq = [
    {
      q: "Are these the real Cambridge papers?",
      a: `Yes. Original Cambridge files, ${YEAR_RANGE}: question papers, mark schemes, inserts, examiner reports and grade thresholds. They open exactly as Cambridge published them.`,
    },
    {
      q: "How do I find one paper fast?",
      a: "Type the code on its front page, like 2281/12/M/J/25. Or type it the way you'd say it: economics june 2024 paper 2. Both work.",
    },
    {
      q: "Which papers mark themselves?",
      a: "Every multiple choice paper. Tap your answers, press Mark it, and you get your score, your grade on that paper and every question you missed. You mark written papers yourself, with the mark scheme beside them.",
    },
    {
      q: "Is it actually free?",
      a: "Yes. There are no ads and you do not sign up. Your progress is saved on your own phone.",
    },
    {
      q: "My syllabus changed in 2027. Are these still worth doing?",
      a: "Yes. Business moved to new codes (0450 is now 0264, 7115 is now 7081). Accounting and Economics kept their codes with refreshed content. The ideas these papers test haven't gone anywhere, and where a topic is brand new in 2027, the topical pages say so.",
    },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }])} />
      <JsonLd data={faqLd(faq)} />
      <div className="mx-auto max-w-5xl px-5 pb-20 pt-10 md:pt-16">
        <header className="mx-auto max-w-2xl text-center">
          <h1 className="text-5xl font-bold tracking-tight text-foreground md:text-7xl">Past papers</h1>
          <PaperSearch quiet className="mt-10 text-left" />
          <div className="app-only mt-5 flex justify-center">
            <PastPapersNav className="w-fit max-w-full" />
          </div>
        </header>

        <ContinueStrip />

        <section aria-labelledby="pick-h" className="mt-14">
          <h2 id="pick-h" className="sr-only">
            Syllabuses
          </h2>
          <div className="pc-surface mt-5 overflow-hidden rounded-card">
            <div className="hidden grid-cols-[180px_repeat(3,minmax(0,1fr))] border-b border-hairline md:grid">
              <span />
              {SUBJECTS.map((sub) => (
                <span key={sub} className="px-6 py-4 text-sm font-semibold text-muted-foreground">
                  {sub}
                </span>
              ))}
            </div>
            {PAPER_LEVELS.map((lvl, i) => (
              <div key={lvl} className={`grid md:grid-cols-[180px_repeat(3,minmax(0,1fr))] ${i ? "border-t border-hairline" : ""}`}>
                <p className="px-5 pb-1 pt-5 text-base font-bold text-foreground md:flex md:items-center md:px-6 md:py-6">{lvl === "AS and A Level" ? "AS and A Level" : lvl}</p>
                <ul className="grid grid-cols-3 gap-2 px-5 pb-5 pt-2 md:contents">
                  {SUBJECTS.map((sub) => {
                    const s = PAST_PAPER_SYLLABI.find((x) => x.level === lvl && x.subject === sub);
                    if (!s) return <li key={sub} />;
                    return (
                      <li key={sub} className="md:border-l md:border-hairline">
                        <Link prefetch={false}
                          href={`/past-papers/${s.slug}`}
                          className="flex h-full flex-col justify-start rounded-tile border border-hairline px-3 py-3 transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold md:rounded-none md:border-0 md:px-6 md:py-6"
                        >
                          {/* Label, code and note sit on the same lines in every tile; the note line is kept even when empty. */}
                          <span className="text-xs leading-4 text-muted-foreground md:hidden">{sub}</span>
                          <span className="mt-1 text-xl font-bold leading-7 tabular-nums text-foreground md:mt-0 md:text-2xl">
                            <span className="relative">
                              {s.code}
                              <MineDot code={s.code} />
                            </span>
                          </span>
                          <span className="mt-0.5 min-h-8 text-xs leading-4 text-faint md:min-h-0 md:text-sm">{changeNote(s)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <QuietClassLine />

        <Section title="Questions students ask">
          <FaqList items={faq} />
        </Section>

        <RelatedLinks
          max={14}
          links={[
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/past-papers/2027-mocks", label: "2027 Paper 1 mocks: 40 questions, Accounting and Economics" },
            { href: "/past-papers/predicted-papers", label: "Is a topic ever due? I checked 200 real papers" },
            { href: "/past-papers/search", label: "Search inside every past paper" },
            { href: "/past-papers/examiner-reports", label: "Examiner reports: common mistakes by paper" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            { href: "/grade-thresholds", label: "Cambridge grade thresholds" },
            { href: "/tools/grade-predictor", label: "Grade predictor" },
            RESULTS_LINK,
            ...PRIVATE_LINKS,
            { href: "/blog", label: "The Exam Room: exam technique and topic guides" },
          ]}
        />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
