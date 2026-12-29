import { QUESTION_PAGES, questionHref } from "@/lib/question-pages";
import { mapInSearch, questionMapHref } from "@/lib/question-map";
import { mockHref, mockInSearch, MOCKS } from "@/lib/mocks-2027";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { AppLine } from "@/components/landing/AppLine";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section, QuietClassLine } from "@/components/study/StudyBits";
import { SyllabusBrowser, type BrowserSeries } from "@/components/past-papers/SyllabusBrowser";
import { hasTopical } from "@/lib/topical";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { syllabusLinks } from "@/components/study/RelatedLinks";
import { searchName, PAST_PAPER_SYLLABI, fileName, paperHref, paperNumbers, papersFor, pastPaperSyllabus, pdfUrl, seriesHref, sessionKey, sessionLabel, sessionsFor } from "@/lib/past-papers";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import { syllabusByCode, SYLLABI } from "@/lib/syllabus";
import { breadcrumbLd, faqLd } from "@/lib/seo";
import { hubDescription, hubIntro, hubTitle } from "@/lib/paper-seo";
import { reportHref, reportsFor } from "@/lib/examiner-reports";
import { paperNumberHref } from "@/lib/paper-number";
import { STAGES, hasStages, stageHref } from "@/lib/stage";
import { timetableLink } from "@/lib/exam-timetable";

export const dynamicParams = false;
export function generateStaticParams() {
  return PAST_PAPER_SYLLABI.map((s) => ({ slug: s.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = pastPaperSyllabus((await params).slug);
  if (!s) return {};
  // "7707 Past Papers 2022 to 2026: Papers and Mark Schemes", years from the papers held.
  const title = hubTitle(s);
  const description = hubDescription(s);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/past-papers/${s.slug}` },
    openGraph: { title, description, url: `/past-papers/${s.slug}`, type: "website", images: ["/opengraph-image"] },
  };
}

/** One row of the "Keep exploring" list: the same quiet rows as on every other study page. */
const pill =
  "flex min-h-14 items-center justify-between gap-4 py-3 font-semibold text-foreground transition-colors duration-150 after:h-2 after:w-2 after:shrink-0 after:rotate-45 after:border-r-[1.5px] after:border-t-[1.5px] after:border-faint after:content-[''] hover:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default async function PastPaperSyllabusPage({ params }: Props) {
  const s = pastPaperSyllabus((await params).slug);
  if (!s) notFound();
  const papers = papersFor(s.code);
  const worked = QUESTION_PAGES.filter(q => q.s.code === s.code);
  const mock = MOCKS.find(m => mockInSearch(m) && m.levels.some(l => l.code === s.code));
  const practice = [
    ...(mapInSearch(s) ? [{ href: questionMapHref(s), label: "Find a question by topic and year" }] : []),
    ...(mock ? [{ href: mockHref(mock.id), label: `Try a 2027 Paper 1 mock in ${mock.minutes} minutes` }] : []),
    ...(["0452", "7707"].includes(s.code) ? [{ href: "/tools/accounting-formats", label: "Print the accounting formats" }] : []),
  ];
  const series: BrowserSeries[] = sessionsFor(s.code).map((x) => ({
    id: sessionKey(x),
    label: sessionLabel(x),
    href: seriesHref(s.slug, x),
    year: x.y,
    s: x.s,
    er: x.er ? pdfUrl(fileName(s.code, x, "er")) : null,
    gt: x.gt ? pdfUrl(fileName(s.code, x, "gt")) : null,
    papers: papers
      .filter((p) => p.session === x)
      .map((p) => ({ key: p.key, href: paperHref(s.slug, p), num: p.num, pv: p.pv, title: p.title, minutes: p.minutes, marks: p.marks, mcq: p.mcq, insert: p.insert })),
  }));
  const others = PAST_PAPER_SYLLABI.filter((o) => o.code !== s.code && (o.level === s.level || o.subject === s.subject));
  const thresholds = THRESHOLD_PAGES.find((p) => p.code === s.code);
  const syllabus = syllabusByCode(s.code) ?? SYLLABI.find((x) => x.replaces === s.code) ?? null;
  const next = s.next ? syllabusByCode(s.next.code) : s.revised ? syllabus : null;
  const intro = hubIntro(s);
  const tool = syllabusLinks(s.code).find((l) => l.href.startsWith("/tools/"));
  const dates = timetableLink(s.code);
  const faq = [
    {
      q: `Where are the ${s.code} mark schemes?`,
      a: `Right next to each paper. Open one and tap Mark scheme. On a laptop, put them side by side and mark as you go. Inserts are there too, for the papers that use one.`,
    },
    {
      q: "Variant 1, 2, 3: which one do I do?",
      a: "Any. Cambridge writes a few versions of each paper for different time zones, same standard, different questions. Paper 1 variant 2 is the 12 in the file name. More variants just means more practice.",
    },
    {
      q: "How do I actually use past papers?",
      a: "Sit one against the clock. Mark it honestly with the mark scheme. Read the examiner report for that series. Then write down every mark you lost and why. That list is your revision plan, and it's shorter than you think.",
    },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }, { name: s.name, path: `/past-papers/${s.slug}` }])} />
      <JsonLd data={faqLd(faq)} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop code={s.code} search />
        <div><Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short }]} /></div>
        <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-foreground md:text-5xl">{searchName(s)} past papers</h1>
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-base font-semibold">
          {hasTopical(s.code) && (
            <Link prefetch={false} href={`/past-papers/${s.slug}/topics`} className="inline-flex min-h-11 items-center text-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:decoration-foreground">
              Revise by topic
            </Link>
          )}
          {worked.length > 0 && (
            <a href="#worked" className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:text-foreground">
              Worked solutions
            </a>
          )}
          {hasTopical(s.code) && (
            <Link prefetch={false} href={`/past-papers/${s.slug}/most-repeated-topics`} className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:text-foreground">
              Most repeated topics
            </Link>
          )}
          {hasStages(s) &&
            STAGES.map((x) => (
              <Link prefetch={false} key={x.id} href={stageHref(s.slug, x)} className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:text-foreground">
                {x.word} papers only
              </Link>
            ))}
          {(s.next || s.revised) && next && (
            <Link prefetch={false} href={`/syllabus/${next.slug}`} className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:text-foreground">
              What changed for 2027
            </Link>
          )}
          {(s.next || s.revised) && (
            <Link prefetch={false} href={`/past-papers/2027-changes#${s.next?.code ?? s.code}`} className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:text-foreground">
              Old papers and the 2027 changes
            </Link>
          )}
        </p>

        <div className="mt-10">
          <SyllabusBrowser series={series} papers={paperNumbers(s.code)} />
        </div>

        {worked.length > 0 && (
          <details id="worked" className="mt-8 scroll-mt-28">
            <summary className="cursor-pointer py-4 text-lg font-semibold text-foreground focus-visible:outline-gold">
              Worked solutions: {worked.length} questions
            </summary>
            <ul className="pb-3">
              {worked.map(q => (
                <li key={q.id}>
                  <Link prefetch={false} href={questionHref(q)} className="block py-3 focus-visible:outline-gold">
                    <span className="block text-sm tabular-nums text-muted-foreground">Paper {q.p.pv}, {sessionLabel(q.p.session)}, question {q.n}, {q.marks} marks</span>
                    <span className="text-balance font-semibold text-foreground">{q.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        {practice.length > 0 && (
          <nav aria-label="Practise this syllabus" className="mt-6 flex flex-wrap gap-x-6">
            {practice.map(l => <Link prefetch={false} key={l.href} href={l.href} className="py-3 font-semibold text-body underline underline-offset-4 focus-visible:outline-gold">{l.label}</Link>)}
          </nav>
        )}

        <QuietClassLine subject={s.subject} level={s.level} />

        <AppLine className="mt-10" />

        {intro.length > 0 && (
          <section aria-labelledby="about-p" className="mt-12 border-t border-hairline pt-6">
            <h2 id="about-p" className="text-sm font-semibold text-muted-foreground">About these papers</h2>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-faint">{intro.join(" ")}</p>
          </section>
        )}

        <Section title="Keep exploring">
          <nav aria-label="Also for this syllabus" className="flex flex-col divide-y divide-hairline border-y border-hairline text-lg">
            {paperNumbers(s.code).map((n) => (
              <Link prefetch={false} key={n.num} href={paperNumberHref(s.slug, n.num)} className={pill}>
                Every {s.code} Paper {n.num}
                {n.title ? `: ${n.title}` : ""}
              </Link>
            ))}
            {dates && (
              <Link prefetch={false} href={dates.href} className={pill}>
                {dates.label}
              </Link>
            )}
            {others.map((o) => (
              <Link prefetch={false} key={o.code} href={`/past-papers/${o.slug}`} className={pill}>
                {o.level === s.level ? o.short : `${o.level === "AS and A Level" ? "A Level" : o.level} ${o.code}`} papers
              </Link>
            ))}
            {reportsFor(s.code)[0] && (
              <Link prefetch={false} href={reportHref(reportsFor(s.code)[0])} className={pill}>
                Examiner report: common mistakes by paper
              </Link>
            )}
            {thresholds && (
              <Link prefetch={false} href={`/grade-thresholds/${thresholds.slug}`} className={pill}>
                Grade thresholds for {thresholds.name}
              </Link>
            )}
            {syllabus && (
              <Link prefetch={false} href={`/syllabus/${syllabus.slug}`} className={pill}>
                {syllabus.name} syllabus checklist
              </Link>
            )}
            {tool && (
              <Link prefetch={false} href={tool.href} className={pill}>
                {tool.label}
              </Link>
            )}
            <Link prefetch={false} href="/tools/grade-predictor" className={pill}>
              Grade predictor
            </Link>
          </nav>
        </Section>

        <Section title="Questions students ask">
          <dl className="space-y-6">
            {faq.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold text-foreground">{f.q}</dt>
                <dd className="mt-1.5 text-lg leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <p className="mt-12 text-sm text-faint">
          Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.
        </p>
      </div>
    </MarketingShell>
  );
}
