import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PaperView, type ViewDoc } from "@/components/past-papers/PaperView";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { SessionFiles, SessionSwitch } from "@/components/past-papers/SessionPanel";
import { SharePaper } from "@/components/past-papers/SharePaper";
import { formatDate } from "@/lib/time";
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
import paperText from "@/lib/past-paper-text.json";
import { articlesForPaper, articlesForPaperNumber, paperDescription, paperQuestions } from "@/lib/paper-seo";
import { reportForPaper } from "@/lib/examiner-reports";
import { QuestionByQuestion } from "@/components/papers/QuestionByQuestion";
import { WorkedSolution } from "@/components/papers/WorkedSolution";
import { SeriesPage } from "@/components/past-papers/SeriesPage";
import { seriesDescription, seriesFor, seriesTitle } from "@/lib/series";
import { PaperNumberPage } from "@/components/past-papers/PaperNumberPage";
import { paperNumberBySlug, paperNumberDescription, paperNumberHref, paperNumberSlug, paperNumberTitle } from "@/lib/paper-number";
import { StagePage } from "@/components/past-papers/StagePage";
import { STAGES, hasStages, stageBySlug, stageDescription, stageHref, stageName, stageOfPaper, stagePapers, stageTitle } from "@/lib/stage";
import { hasTopical } from "@/lib/topical";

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
  // Code first, then the subject in words, so the result reads clearly in Google.
  const title = `${cieCode(p)} ${s.subject} Past Paper${p.ms ? " and Mark Scheme" : ""}`;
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

  // The paper's own words, for search engines and screen readers. Skipped when
  // the PDF's text lost its spaces (some older papers), as it would read badly.
  const textPages = ((paperText as unknown as Record<string, Array<[string, string]>>)[f.qp.name] ?? []).filter(([, t]) => (t.match(/ /g)?.length ?? 0) > t.length / 9);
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

  const sameSeries = all.filter((o) => o.session === p.session && o.key !== p.key);
  const otherYears = all.filter((o) => o.num === p.num && o.session !== p.session && (o.pv.slice(-1) === p.pv.slice(-1) || o.session.s === "m"));
  const i = all.findIndex((o) => o.key === p.key);
  const newer = all[i - 1] ?? null;
  const older = all[i + 1] ?? null;
  const stage = stageOfPaper(s, p.num);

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
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: `/past-papers/${s.slug}` }, { name: sessionLabel(p.session), href: seriesHref(s.slug, p.session) }, { name: code }]} />
          <PaperSearch compact className="w-full sm:w-[320px]" />
        </div>

        <header className="mt-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-title font-bold leading-tight tracking-tight text-foreground md:text-4xl">
              <span className="tabular-nums">{code}</span>
              <span className="block text-lg font-medium leading-snug text-muted-foreground md:text-xl">
                {s.name} · {sessionLabel(p.session)} · {paperTitle(p)}
                {variantText(p)}
              </span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ul className="flex flex-wrap gap-2 text-sm tabular-nums text-muted-foreground">
              {p.minutes && <li className="rounded-full border border-hairline px-3 py-1">{time(p.minutes)}</li>}
              {p.marks && <li className="rounded-full border border-hairline px-3 py-1">{p.marks} marks</li>}
              {f.qp.pages > 0 && <li className="rounded-full border border-hairline px-3 py-1">{f.qp.pages} pages</li>}
            </ul>
            <SharePaper url={absolute(url)} title={`${code} ${s.subject} past paper`} code={code} />
          </div>
          <p className="w-full break-words text-xs tabular-nums text-faint">
            Prepared by Hamza Teaches · Updated <time dateTime={updated}>{formatDate(updated)}</time>
            <span className="mx-1.5" aria-hidden>·</span>
            Files: {f.qp.name}
            {f.ms ? `, ${f.ms.name}` : ""}
            {f.insert ? `, ${f.insert.name}` : ""}
          </p>
        </header>

        <div className="mt-4">
          <SessionSwitch s={s} all={all} p={p} />
        </div>

        <div className="mt-2">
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
          />
        </div>

        <SessionFiles s={s} all={all} p={p} />

        <section aria-labelledby="about-h" className="mt-14 max-w-[70ch]">
          <h2 id="about-h" className="text-lg font-semibold text-foreground">
            About this paper
          </h2>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">{about}</p>
        </section>

        <WorkedSolution qpName={f.qp.name} code={code} />

        <QuestionByQuestion rows={questions} code={code} />

        {textPages.length > 0 && (
          <details className="pc-surface group mt-8 max-w-[70ch] rounded-card px-5 py-1 open:pb-5">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              Read the question paper as text
              <span aria-hidden className="text-lg text-faint transition-transform duration-200 group-open:rotate-45">+</span>
            </summary>
            <div className="mt-2 space-y-5 text-sm leading-relaxed text-muted-foreground">
              {textPages.map(([n, t]) => (
                <section key={n} aria-label={`Page ${n}`}>
                  <h3 className="text-xs font-semibold text-faint">Page {n}</h3>
                  <p className="mt-1 whitespace-pre-line">{t}</p>
                </section>
              ))}
            </div>
          </details>
        )}

        <div className="mt-10 grid gap-10 md:grid-cols-[1fr_1fr] md:gap-12">
          {t ? (
            <section aria-labelledby="gt-h">
              <h2 id="gt-h" className="text-lg font-semibold text-foreground">
                Grade thresholds
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Minimum marks out of {t.max} on {p.code}/{p.pv}, {sessionLabel(p.session)}.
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
                    <a href={f.er} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                      Examiner report
                    </a>
                  )}
                  {f.gt && (
                    <a href={f.gt} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                      Full threshold table
                    </a>
                  )}
                </p>
              )}
            </section>
          ) : (
            <span />
          )}

          <nav aria-labelledby="more-h">
            <h2 id="more-h" className="text-lg font-semibold text-foreground">
              Keep going
            </h2>
            <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
              <li>
                <Link href={paperNumberHref(s.slug, p.num)} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                  <span className="text-base font-semibold tabular-nums text-foreground underline-offset-4 group-hover:underline">
                    Every {s.code} Paper {p.num}
                  </span>
                  <span className="text-sm text-faint">{t ? `${t.grades[0][0]} grade marks by year` : "All years"}</span>
                </Link>
              </li>
              {stage && (
                <li>
                  <Link href={stageHref(s.slug, stage)} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                    <span className="text-base font-semibold text-foreground underline-offset-4 group-hover:underline">{stageName(s, stage)} papers</span>
                    <span className="text-sm text-faint">{stagePapers(stage)}</span>
                  </Link>
                </li>
              )}
              {[...(newer ? [{ o: newer, l: "Newer" }] : []), ...(older ? [{ o: older, l: "Older" }] : []), ...sameSeries.slice(0, 3).map((o) => ({ o, l: "Same series" })), ...otherYears.slice(0, 3).map((o) => ({ o, l: `Paper ${p.num}` }))]
                .filter((x, i, a) => a.findIndex((y) => y.o.key === x.o.key) === i)
                .slice(0, 7)
                .map(({ o, l }) => (
                  <li key={o.key}>
                    <Link href={paperHref(s.slug, o)} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                      <span className="text-base font-semibold tabular-nums text-foreground underline-offset-4 group-hover:underline">{cieCode(o)}</span>
                      <span className="text-sm text-faint">{l}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        </div>

        {report && report.mistakes.length > 0 && (
          <section aria-labelledby="er-h" className="mt-12 max-w-[70ch]">
            <h2 id="er-h" className="text-lg font-semibold text-foreground">
              Where marks were lost on this paper
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-body marker:text-faint">
              {report.mistakes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <Link href={report.href} className="mt-3 inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
              Read the {report.label}
            </Link>
          </section>
        )}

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

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
