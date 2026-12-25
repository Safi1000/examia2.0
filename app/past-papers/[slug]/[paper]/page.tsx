import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { AppLine } from "@/components/landing/AppLine";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PaperView, type ViewDoc } from "@/components/past-papers/PaperView";
import type { MarkQuestion } from "@/components/past-papers/MarkPanel";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { PaperPicker, SessionFiles } from "@/components/past-papers/SessionPanel";
import { PaperTabs, type PaperTab } from "@/components/past-papers/PaperTabs";
import { SharePaper } from "@/components/past-papers/SharePaper";
import {
  PAPERS_UPDATED,
  PAST_PAPER_SYLLABI,
  answerKey,
  cieCode,
  filesFor,
  paperBySlug,
  paperHref,
  paperNumbers,
  paperTitle,
  papersFor,
  pastPaperSyllabus,
  seriesHref,
  seriesSlug,
  sessionBySlug,
  sessionLabel,
  thresholdsFor,
  type Paper,
} from "@/lib/past-papers";
import { absolute, breadcrumbLd } from "@/lib/seo";
import { articlesForPaper, articlesForPaperNumber, paperDescription, paperQuestions, paperSeoTitle } from "@/lib/paper-seo";
import { reportForPaper } from "@/lib/examiner-reports";
import { QuestionByQuestion } from "@/components/papers/QuestionByQuestion";
import { WorkedSolution, solutionFor } from "@/components/papers/WorkedSolution";
import { SeriesPage } from "@/components/past-papers/SeriesPage";
import { seriesDescription, seriesFor, seriesTitle } from "@/lib/series";
import { PaperNumberPage } from "@/components/past-papers/PaperNumberPage";
import { paperNumberBySlug, paperNumberDescription, paperNumberHref, paperNumberSlug, paperNumberTitle } from "@/lib/paper-number";
import { StagePage } from "@/components/past-papers/StagePage";
import { STAGES, hasStages, stageBySlug, stageDescription, stageHref, stageName, stageOfPaper, stageTitle } from "@/lib/stage";
import { hasTopical } from "@/lib/topical";
import { directPaperPdf } from "@/lib/paper-files";

export const dynamicParams = false;
export function generateStaticParams() {
  // Each paper, plus one page per exam series ("may-june-2025"), one per paper number ("paper-3")
  // and, for the A Level syllabuses, the AS Level and A2 halves ("as-level", "a2-level").
  return PAST_PAPER_SYLLABI.flatMap((s) => [
    ...papersFor(s.code).map((p) => ({ slug: s.slug, paper: p.slug })),
    ...seriesFor(s).map((x) => ({ slug: s.slug, paper: seriesSlug(x) })),
    ...paperNumbers(s.code).map((n) => ({ slug: s.slug, paper: paperNumberSlug(n.num) })),
    ...(hasStages(s) ? STAGES.map((x) => ({ slug: s.slug, paper: x.slug })) : []),
  ]);
}

type Props = { params: Promise<{ slug: string; paper: string }> };

async function load(params: Props["params"]) {
  const { slug, paper } = await params;
  const s = pastPaperSyllabus(slug);
  const p = s ? paperBySlug(s.code, paper) : null;
  return s && p ? { s, p } : null;
}

/** A whole exam series ("may-june-2025") shares this part of the address with the single papers. */
async function loadSeries(params: Props["params"]) {
  const { slug, paper } = await params;
  const s = pastPaperSyllabus(slug);
  const x = s ? sessionBySlug(s.code, paper) : null;
  return s && x && seriesFor(s).includes(x) ? { s, x } : null;
}

/** Every paper of one paper number ("paper-3") shares this part of the address too. */
async function loadNumber(params: Props["params"]) {
  const { slug, paper } = await params;
  const s = pastPaperSyllabus(slug);
  const num = s ? paperNumberBySlug(s, paper) : null;
  return s && num ? { s, num } : null;
}

/** The AS Level or A2 half of an A Level syllabus ("as-level") shares it as well. */
async function loadStage(params: Props["params"]) {
  const { slug, paper } = await params;
  const s = pastPaperSyllabus(slug);
  const stage = s ? stageBySlug(s, paper) : null;
  return s && stage ? { s, stage } : null;
}

const variantText = (p: Paper) => (p.pv.length > 1 ? `, variant ${p.pv.slice(-1)}` : "");
const time = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const series = await loadSeries(params);
  if (series) {
    const title = seriesTitle(series.s, series.x);
    const description = seriesDescription(series.s, series.x);
    const url = seriesHref(series.s.slug, series.x);
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
    };
  }
  const number = await loadNumber(params);
  if (number) {
    const title = paperNumberTitle(number.s, number.num);
    const description = paperNumberDescription(number.s, number.num);
    const url = paperNumberHref(number.s.slug, number.num);
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
    };
  }
  const half = await loadStage(params);
  if (half) {
    const title = stageTitle(half.s, half.stage);
    const description = stageDescription(half.s, half.stage);
    const url = stageHref(half.s.slug, half.stage);
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
    };
  }
  const x = await load(params);
  if (!x) return {};
  const { s, p } = x;
  // Code first; a paper with a worked solution says so (see paperSeoTitle).
  const title = paperSeoTitle(s, p);
  // Opens with this paper's own facts (A grade mark, length, questions), 140 to 158 characters.
  const description = paperDescription(s, p);
  const url = paperHref(s.slug, p);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article", images: ["/opengraph-image"] },
  };
}


export default async function PaperPage({ params }: Props) {
  const series = await loadSeries(params);
  if (series) return <SeriesPage s={series.s} x={series.x} />;
  const number = await loadNumber(params);
  if (number) return <PaperNumberPage s={number.s} num={number.num} guides={await articlesForPaperNumber(number.s, number.num)} />;
  const half = await loadStage(params);
  if (half) return <StagePage s={half.s} stage={half.stage} />;
  const x = await load(params);
  if (!x) notFound();
  const { s, p } = x;
  const f = filesFor(p);
  const all = papersFor(s.code);
  const t = thresholdsFor(p);
  const key = answerKey(p);
  const code = cieCode(p);
  const url = paperHref(s.slug, p);

  const questions = paperQuestions(s, p);
  // Up to two articles for this syllabus and paper, ahead of the calculator link.
  const articles = await articlesForPaper(s, p);
  const report = reportForPaper(p);
  // The newest real change behind this page: the paper data, or the examiner report notes shown on it.
  const updated = [PAPERS_UPDATED, ...(report && report.mistakes.length > 0 ? [report.published] : [])].sort().at(-1)!;
  const related = [
    ...syllabusLinks(s.code, ["tool", "report", "tuition", "sheet", "diagrams"]),
    ...(hasTopical(s.code) ? [{ href: `/past-papers/${s.slug}/most-repeated-topics`, label: `${s.code} most repeated topics` }] : []),
    ...articles,
    ...syllabusLinks(s.code, ["papers", "topical", "checklist", "thresholds", "tuition", "report"]),
    ...syllabusLinks(s.code, ["papers", "topical", "checklist", "thresholds", "report", "sheet", "diagrams", "tool"]),
  ];
  const levelWord = s.level === "AS and A Level" ? "Cambridge International AS and A Level" : `Cambridge ${s.level}`;
  const topA = t?.grades.find(([g]) => g === "A");
  const about = [
    `${p.code}/${p.pv} is ${paperTitle(p)}${p.pv.length > 1 ? ` (variant ${p.pv.slice(-1)})` : ""} of ${levelWord} ${s.subject === "Business" && s.level !== "AS and A Level" ? "Business Studies" : s.subject}, sat in ${sessionLabel(p.session)}.`,
    p.minutes && p.marks ? `It lasts ${time(p.minutes)} and is marked out of ${p.marks}${key ? `, with ${key.length} multiple choice questions` : ""}.` : "",
    topA && t ? `A grade A on this paper needed ${topA[1]} out of ${t.max}.` : "",
    `The question paper${f.ms ? ", mark scheme" : ""}${f.insert ? ", insert" : ""}${f.er ? " and the examiner report for the series" : ""} are all here, free to read, download and print.`,
    s.next ? `From ${s.next.from} this syllabus is ${s.next.code}; these ${p.code} papers are still the closest practice for it.` : "",
    key ? "Practise it timed on this page and your answers are marked the moment you finish." : "Practise it timed on this page, mark it with the mark scheme, and see the grade your mark gets.",
  ]
    .filter(Boolean)
    .join(" ");

  const docs: ViewDoc[] = [
    { id: "qp", label: "Question paper", pdf: f.qp.pdf, name: f.qp.name, pages: f.qp.pages, ratios: f.qp.ratios },
    ...(f.ms ? [{ id: "ms" as const, label: "Mark scheme", pdf: f.ms.pdf, name: f.ms.name, pages: f.ms.pages, ratios: f.ms.ratios }] : []),
    ...(f.insert ? [{ id: "in" as const, label: "Insert", pdf: f.insert.pdf, name: f.insert.name, pages: f.insert.pages, ratios: f.insert.ratios }] : []),
  ];

  const stage = stageOfPaper(s, p.num);

  // What "Log my mark" lists for a written paper: every part with its marks where a worked
  // solution gives them, else just the question numbers; the first topic each question is filed under.
  const solved = solutionFor(f.qp.name);
  const topicOf = (n: number) => {
    const tp = questions.find((r) => r.n === n)?.topics[0];
    return tp ? { name: tp.name, href: tp.href } : null;
  };
  const markQuestions: MarkQuestion[] = key
    ? []
    : solved
      ? solved.questions.map((q, i) => ({ title: q.title, topic: topicOf(i + 1), parts: q.parts.map((x) => ({ label: x.label, title: x.title, marks: x.marks })) }))
      : questions.map((r) => ({ title: `Question ${r.n}`, topic: topicOf(r.n), parts: [{ label: String(r.n), title: "", marks: null }] }));

  const quiet = "inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground";
  // Everything written about this paper, behind one toggle: only the parts this paper has.
  const tabs: PaperTab[] = [
    ...(solved ? [{ id: "solution", label: "Worked solution", content: <WorkedSolution qpName={f.qp.name} code={code} pageHref={(n) => `${url}/question-${n}`} /> }] : []),
    ...(questions.length ? [{ id: "questions", label: key ? "Questions and answers" : "Questions", content: <QuestionByQuestion rows={questions} code={code} /> }] : []),
    ...(t
      ? [
          {
            id: "thresholds",
            label: "Grade thresholds",
            content: (
              <section aria-labelledby="gt-h">
                <h2 id="gt-h" className="text-lg font-semibold text-foreground">
                  Grade thresholds
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  The lowest mark for each grade, out of {t.max}, on {p.code}/{p.pv}, {sessionLabel(p.session)}.
                </p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {t.grades.map(([g, n]) => (
                    <li key={g} className="pc-surface min-w-[64px] rounded-tile px-3 py-2.5 text-center">
                      <span className="block text-xs font-semibold text-muted-foreground">{g}</span>
                      <span className="block text-xl font-bold tabular-nums text-foreground">{n}</span>
                    </li>
                  ))}
                </ul>
                {(f.er || f.gt) && (
                  <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    {f.er && (
                      <a href={directPaperPdf(f.er)} target="_blank" rel="noopener nofollow" className={quiet}>
                        Examiner report
                      </a>
                    )}
                    {f.gt && (
                      <a href={directPaperPdf(f.gt)} target="_blank" rel="noopener nofollow" className={quiet}>
                        Full threshold table
                      </a>
                    )}
                  </p>
                )}
              </section>
            ),
          },
        ]
      : []),
    ...(report && report.mistakes.length > 0
      ? [
          {
            id: "lost",
            label: "Where marks were lost",
            content: (
              <section aria-labelledby="er-h" className="max-w-[70ch]">
                <h2 id="er-h" className="text-lg font-semibold text-foreground">
                  Where marks were lost on this paper
                </h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-body marker:text-faint">
                  {report.mistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
                <Link prefetch={false} href={report.href} className={`mt-3 ${quiet}`}>
                  Read the {report.label}
                </Link>
              </section>
            ),
          },
        ]
      : []),
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "LearningResource",
          name: `${code} ${s.name} ${sessionLabel(p.session)} ${paperTitle(p)}`,
          url: absolute(url),
          learningResourceType: "Past paper",
          educationalLevel: s.level,
          about: s.subject,
          inLanguage: "en",
          isAccessibleForFree: true,
          ...(p.minutes ? { timeRequired: `PT${p.minutes}M` } : {}),
          provider: { "@type": "Organization", name: "Hamza Teaches", url: absolute("/") },
          author: { "@type": "Organization", name: "Hamza Teaches", url: absolute("/") },
          dateModified: updated,
          isPartOf: { "@type": "CollectionPage", name: `${s.name} past papers`, url: absolute(`/past-papers/${s.slug}`) },
        }}
      />
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Past papers", path: "/past-papers" },
          { name: s.name, path: `/past-papers/${s.slug}` },
          { name: sessionLabel(p.session), path: seriesHref(s.slug, p.session) },
          { name: code, path: url },
        ])}
      />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-5 md:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link prefetch={false} href={`/past-papers/${s.slug}`} className="-ml-3 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
            <span aria-hidden>‹</span>
            All {s.short} papers
          </Link>
          <PaperSearch compact className="w-full sm:w-[320px]" />
        </div>

        <header className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-title font-bold leading-tight tracking-tight text-foreground md:text-4xl">
              <span className="tabular-nums">{code}</span>
              <span className="block text-lg font-medium leading-snug text-muted-foreground md:text-xl">
                {s.name}, {sessionLabel(p.session)}, {paperTitle(p)}
                {variantText(p)}
              </span>
            </h1>
            <p className="mt-2 text-base tabular-nums text-muted-foreground">{[p.minutes ? time(p.minutes) : "", p.marks ? `${p.marks} marks` : "", f.qp.pages > 0 ? `${f.qp.pages} pages` : ""].filter(Boolean).join(", ")}</p>
          </div>
          <SharePaper url={absolute(url)} title={`${code} ${s.subject} past paper`} code={code} />
        </header>

        <div className="mt-7">
          <PaperPicker s={s} all={all} p={p} numbers={paperNumbers(s.code)} />
        </div>

        <div className="mt-4">
          <PaperView
            pkey={p.key}
            code={code}
            label={`${s.short}, ${sessionLabel(p.session)}, ${paperTitle(p)}`}
            url={url}
            minutes={p.minutes}
            marks={p.marks}
            docs={docs}
            answer={key}
            thresholds={t ? { ...t, series: sessionLabel(p.session) } : null}
            report={f.er}
            markQuestions={markQuestions}
          />
        </div>

        <SessionFiles s={s} all={all} p={p} />

        <PaperTabs tabs={tabs} className="mt-12" />

        <section aria-labelledby="about-h" className="mt-14 max-w-[70ch]">
          <h2 id="about-h" className="text-lg font-semibold text-foreground">
            About this paper
          </h2>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">{about}</p>
          <p className="mt-3 flex flex-wrap gap-x-6">
            <Link prefetch={false} href={paperNumberHref(s.slug, p.num)} className={quiet}>
              Every {s.code} Paper {p.num}
            </Link>
            {stage && (
              <Link prefetch={false} href={stageHref(s.slug, stage)} className={quiet}>
                {stageName(s, stage)} papers
              </Link>
            )}
          </p>
        </section>

        <RelatedLinks small links={related} max={11} className="mt-12 max-w-[70ch]" />

        <div className="mx-auto max-w-4xl">
          <TrialBox
            from={`past-paper:${code}`}
            subject={s.subject}
            level={s.trialLevel}
            title="Lost marks you can't explain?"
            body={`That's what I fix in class: the exact ${s.short} questions you keep dropping marks on, with the mark scheme open. Start with one free lesson.`}
          />
        </div>

        <AppLine className="mt-12" />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
