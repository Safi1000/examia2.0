import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { preconnect } from "react-dom";
import { JsonLd } from "@/components/JsonLd";
import { AppLine } from "@/components/landing/AppLine";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { QuietClassLine } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PaperView, type ViewDoc } from "@/components/past-papers/PaperView";
import type { MarkQuestion } from "@/components/past-papers/MarkPanel";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { PaperTop } from "@/components/past-papers/PaperTop";
import { PaperPicker, SessionFiles } from "@/components/past-papers/SessionPanel";
import { PaperTabs, type PaperTab } from "@/components/past-papers/PaperTabs";
import { SharePaper } from "@/components/past-papers/SharePaper";
import {
  PAST_PAPER_SYLLABI,
  answerKey,
  cieCode,
  filesFor,
  nextPapers,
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
import { articlesForPaper, articlesForPaperNumber, paperDescription, paperPageUpdated, paperQuestions, paperSeoTitle } from "@/lib/paper-seo";
import { reportForPaper } from "@/lib/examiner-reports";
import { QuestionByQuestion } from "@/components/papers/QuestionByQuestion";
import { WorkedSolution, solutionFor } from "@/components/papers/WorkedSolution";
import { SeriesPage } from "@/components/past-papers/SeriesPage";
import { paperRobots } from "@/lib/paper-in-search";
import { searchRobots, sessionInSearch } from "@/lib/search-visible";
import { seriesDescription, seriesFor, seriesTitle } from "@/lib/series";
import { PaperNumberPage } from "@/components/past-papers/PaperNumberPage";
import { paperNumberBySlug, paperNumberDescription, paperNumberHref, paperNumberSlug, paperNumberTitle } from "@/lib/paper-number";
import { StagePage } from "@/components/past-papers/StagePage";
import { STAGES, hasStages, stageBySlug, stageDescription, stageHref, stageName, stageOfPaper, stageTitle } from "@/lib/stage";
import { hasTopical } from "@/lib/topical";
import { directPaperImg, directPaperPdf } from "@/lib/paper-files";
import { marginsFree, paperGuide } from "@/lib/paper-guide";
import { fairScale } from "@/lib/fair-scale";
import { questionPagesFor } from "@/lib/question-pages";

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
      ...searchRobots(sessionInSearch(series.x)),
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
    ...paperRobots(p),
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
  // The page pictures come from storage, not from this address: open that line early.
  preconnect(new URL(directPaperImg("/papers/img/"), absolute("/")).origin);
  const guide = paperGuide(s, p);

  const questions = paperQuestions(s, p);
  // Up to two articles for this syllabus and paper, ahead of the calculator link.
  const articles = await articlesForPaper(s, p);
  const report = reportForPaper(p);
  const updated = paperPageUpdated(p, report?.mistakes.length ? report.published : undefined);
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
    { id: "qp", label: "Question paper", pdf: f.qp.pdf, name: f.qp.name, pages: f.qp.pages, ratios: f.qp.ratios, crop: marginsFree(f.qp.name) },
    ...(f.ms ? [{ id: "ms" as const, label: "Mark scheme", pdf: f.ms.pdf, name: f.ms.name, pages: f.ms.pages, ratios: f.ms.ratios, crop: marginsFree(f.ms.name) }] : []),
    ...(f.insert ? [{ id: "in" as const, label: "Insert", pdf: f.insert.pdf, name: f.insert.name, pages: f.insert.pages, ratios: f.insert.ratios, crop: marginsFree(f.insert.name) }] : []),
  ];

  const stage = stageOfPaper(s, p.num);

  // What "Log my mark" lists for a written paper: every part with its marks where a worked
  // solution gives them, else each question with its marks where those are certain.
  const solved = solutionFor(f.qp.name);
  const markQuestions: MarkQuestion[] = key
    ? []
    : solved
      ? solved.questions.map((q, i) => ({ n: i + 1, title: q.title, topic: guide.find((g) => g.n === i + 1)?.topic?.name, parts: q.parts.map((x) => ({ label: x.label, title: x.title, marks: x.marks })) }))
      : guide.map((g) => ({ n: g.n, title: `Question ${g.n}`, topic: g.topic?.name, parts: [{ label: String(g.n), title: "", marks: g.marks }] }));

  // How hard this paper was, from its own A mark and the usual one.
  const scale = fairScale(p);
  const feel = scale && (scale.feel === "normal" ? `About as hard as usual. An A needed ${scale.a}.` : `${scale.feel === "harder" ? "Harder" : "Easier"} than usual. An A needed ${scale.a}, usually ${scale.usualA}.`);

  const quiet = "inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground";
  // Everything written about this paper, behind one toggle: only the parts this paper has.
  const tabs: PaperTab[] = [
    ...(solved ? [{ id: "solution", label: "Worked solution", content: <WorkedSolution qpName={f.qp.name} code={code} pageHref={questionPagesFor(p).length ? (n) => `${url}/question-${n}` : undefined} /> }] : []),
    ...(questions.length ? [{ id: "questions", label: key ? "Answer key and topics" : "Topics and help", content: <QuestionByQuestion rows={questions} code={code} help={guide.filter((g) => g.notes.length > 0 || g.solved || g.topic?.why).map((g) => g.n)} /> }] : []),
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
          // The paper itself is Cambridge's; Hamza Teaches only provides this page.
          copyrightHolder: { "@type": "Organization", name: "Cambridge University Press & Assessment" },
          provider: { "@type": "Organization", name: "Hamza Teaches", url: absolute("/") },
          description: paperDescription(s, p),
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
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-1 sm:px-5 sm:pt-8 md:pt-10">
        <PaperTop
          back={
            <Link prefetch={false} href={`/past-papers/${s.slug}`} className="-ml-2 inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full px-2 text-sm sm:-ml-3 sm:gap-2 sm:px-3 font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
              <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 3 5 8l5 5" />
              </svg>
              {s.short}
            </Link>
          }
          share={<SharePaper iconOnly url={absolute(url)} title={`${code} ${s.subject} past paper`} />}
          search={<PaperSearch compact />}
          phoneSearch={<PaperSearch compact />}
          header={
            <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
              <div className="min-w-0">
                {/* On a phone the line under the code is short (the paper has to be on the first screen); the full words stay in the HTML. */}
                <h1 className="text-[26px] font-bold leading-[30px] tracking-tight text-foreground sm:text-title sm:leading-tight md:text-4xl">
                  <span className="tabular-nums">{code}</span>{" "}
                  <span className="mt-0.5 block text-sm font-medium leading-5 tracking-normal text-muted-foreground sm:mt-0 sm:text-lg sm:leading-snug sm:tracking-tight md:text-xl">
                    {s.name.replace(` ${s.code}`, "")}
                    <span className="max-sm:hidden"> {s.code}</span>, {sessionLabel(p.session)}, Paper {p.num}
                    {p.title && <span className="max-sm:hidden"> {p.title}</span>}
                    {variantText(p)}
                  </span>
                </h1>
                <p className="text-sm tabular-nums leading-5 text-faint sm:mt-2 sm:text-base sm:text-muted-foreground">
                  {[p.minutes ? time(p.minutes) : "", p.marks ? `${p.marks} marks` : ""].filter(Boolean).join(", ")}
                  {f.qp.pages > 0 && <span className="max-sm:hidden">{`${p.minutes || p.marks ? ", " : ""}${f.qp.pages} pages`}</span>}
                </p>
                {feel && (
                  <Link
                    prefetch={false}
                    href={`${paperNumberHref(s.slug, p.num)}#grade-marks`}
                    className="relative mt-0.5 block text-sm tabular-nums leading-5 text-muted-foreground transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-2.5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:mt-1.5 sm:text-base"
                  >
                    {feel.slice(0, feel.lastIndexOf(" ") + 1)}
                    <span className="whitespace-nowrap">
                      {feel.slice(feel.lastIndexOf(" ") + 1)}
                      <svg aria-hidden viewBox="0 0 16 16" className="-mt-0.5 ml-1 inline-block h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m6 3 5 5-5 5" />
                      </svg>
                    </span>
                  </Link>
                )}
              </div>
              <div className="hidden sm:block">
                <SharePaper url={absolute(url)} title={`${code} ${s.subject} past paper`} code={code} />
              </div>
            </header>
          }
          picker={<PaperPicker s={s} all={all} p={p} numbers={paperNumbers(s.code)} />}
        />

        <div className="mt-2 sm:mt-4">
          <PaperView
            key={p.key}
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
            stops={guide}
            next={nextPapers(p, 12)}
            paper={`${s.code} Paper ${p.num}`}
            scale={scale}
            reportPage={report?.href ?? null}
          />
        </div>

        {/* A phone shows the help with this paper first, then the rest of the series; a computer keeps the series next to the viewer. */}
        <div className="flex flex-col">
          <PaperTabs tabs={tabs} className="mt-10 sm:order-2 sm:mt-12" />
          <SessionFiles s={s} all={all} p={p} />
        </div>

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

        <QuietClassLine subject={s.subject} level={s.level} />

        <AppLine className="mt-12" />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
