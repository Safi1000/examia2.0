import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { PastPapersNav } from "@/components/past-papers/Bits";
import { GradeMarkChart, type ChartColumn } from "@/components/past-papers/GradeMarkChart";
import { formatDate } from "@/lib/time";
import {
  PAPERS_UPDATED,
  PAST_PAPER_SYLLABI,
  cieCode,
  paperHref,
  paperNumbers,
  seriesHref,
  sessionKey,
  sessionLabel,
  type PaperSession,
  type PastPaperSyllabus,
} from "@/lib/past-papers";
import { absolute, breadcrumbLd } from "@/lib/seo";
import { reportHref, reportPublished, reportSeriesLabel } from "@/lib/examiner-reports";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import { changeLabel, paperNumberData, paperNumberHref, stagedTitle, subjectWord, type NumberMark } from "@/lib/paper-number";
import { stageHref, stageName, stageOfPaper, stagePapers } from "@/lib/stage";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { componentCodes, dateLong, examFor, timetableForCode, timetableHref, timetableLink } from "@/lib/exam-timetable";

const time = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);
/** The month students type when they search, short enough to sit under a chart column. */
const MONTH: Record<PaperSession["s"], string> = { m: "Mar", s: "Jun", w: "Nov" };
/** Short series names, so a phone fits the series and its papers on one row. */
const SHORT: Record<PaperSession["s"], string> = { m: "Feb/March", s: "May/June", w: "Oct/Nov" };

const quiet =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const chip =
  "inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-semibold tabular-nums text-foreground transition-colors duration-150 hover:bg-card-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Every paper of one paper number, with its A grade marks, most tested topics and newest examiner notes. */
export function PaperNumberPage({ s, num, guides = [] }: { s: PastPaperSyllabus; num: string; guides?: Array<{ href: string; label: string }> }) {
  const d = paperNumberData(s, num);
  const url = paperNumberHref(s.slug, num);
  const hub = `/past-papers/${s.slug}`;
  const subject = subjectWord(s);
  const levelWord = s.level === "AS and A Level" ? "Cambridge International AS and A Level" : `Cambridge ${s.level}`;
  const name = stagedTitle(d);
  const thresholds = THRESHOLD_PAGES.find((p) => p.code === s.code);
  const report = d.reports[0] ?? null;
  const updated = [PAPERS_UPDATED, ...(report ? [reportPublished(report.r)] : [])].sort().at(-1)!;
  const years = [...new Set(d.series.map((g) => g.x.y))];
  const others = paperNumbers(s.code).filter((p) => p.num !== num);
  const siblings = PAST_PAPER_SYLLABI.filter((o) => o.code !== s.code && o.subject === s.subject && paperNumbers(o.code).some((p) => p.num === num));
  const since = changeLabel(d);
  const stage = stageOfPaper(s, num);
  // This paper's date in the next series, shown only when it is sat under this same syllabus code.
  const timetable = timetableForCode(s.code);
  const sat = examFor(s.code, num);
  const exam = sat && componentCodes(sat).find((c) => c.startsWith(`${s.code}/`)) ? sat : null;
  const dates = timetableLink(s.code);

  const lead = [
    `Paper ${num} is the ${name ? `${name} paper` : "paper"} of ${levelWord} ${subject}.`,
    d.minutes && d.total ? `It lasts ${time(d.minutes)} and is marked out of ${d.total}.` : "",
    d.change && since ? (d.change.total === d.total ? `Before ${since} it lasted ${time(d.change.minutes)}.` : `Before ${since} it lasted ${time(d.change.minutes)} and was marked out of ${d.change.total}.`) : "",
    s.next ? `From ${s.next.from} this syllabus is ${s.next.code}; these ${s.code} papers are still the closest practice for it.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  // The chart reads oldest to newest. Where the paper's total has changed it starts at the first series of today's total, so every mark is out of the same number.
  const low = new Set(d.low.map((r) => r.paper.key));
  const high = new Set(d.high.map((r) => r.paper.key));
  const columns: ChartColumn[] = d.series
    .filter((g) => g.marks.length > 0 && (d.sameTotal || g.marks[0].t.max === d.total))
    .map((g) => ({
      key: sessionKey(g.x),
      label: sessionLabel(g.x),
      month: MONTH[g.x.s],
      year: g.x.y,
      points: g.marks.map((r) => ({
        pv: r.paper.pv,
        value: r.mark,
        mark: r.mark,
        max: r.t.max,
        ...(low.has(r.paper.key) ? { edge: "low" as const } : high.has(r.paper.key) ? { edge: "high" as const } : {}),
      })),
    }))
    .reverse();
  const spread = d.low[0] && d.high[0] && d.low[0].mark !== d.high[0].mark;

  const jump = [
    { href: "#papers", label: "Papers" },
    ...(d.marks.length ? [{ href: "#grade-marks", label: `${d.grade} grade marks` }] : []),
    ...(d.topics ? [{ href: "#topics", label: "Topics tested most" }] : []),
    ...(report ? [{ href: "#examiners", label: "Examiner report" }] : []),
  ];

  const edge = (title: string, rows: NumberMark[]) => {
    const r = rows[0];
    return (
      <div>
        <dt className="flex items-center gap-2.5 text-base text-muted-foreground">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gold" />
          {title}
        </dt>
        <dd className="mt-2">
          <span className="text-5xl font-bold leading-none tracking-tight tabular-nums text-foreground">{r.mark}</span>{" "}
          <span className="text-lg tabular-nums text-muted-foreground">out of {r.t.max}</span>
          <span className="mt-3 block text-base leading-relaxed text-muted-foreground">
            <Link prefetch={false} href={paperHref(s.slug, r.paper)} className={quiet}>
              Paper {r.paper.pv}, {sessionLabel(r.paper.session)}
            </Link>
            {rows.length > 1 ? `, and ${rows.length - 1} other paper${rows.length > 2 ? "s" : ""}` : ""}
          </span>
        </dd>
      </div>
    );
  };

  return (
    <MarketingShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `${s.name} Paper ${num} past papers`,
          url: absolute(url),
          about: s.subject,
          inLanguage: "en",
          isAccessibleForFree: true,
          dateModified: updated,
          isPartOf: { "@type": "CollectionPage", name: `${s.name} past papers`, url: absolute(hub) },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: d.papers.length,
            itemListElement: d.papers.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: `${cieCode(p)} ${subject} question paper${p.ms ? " and mark scheme" : ""}`, url: absolute(paperHref(s.slug, p)) })),
          },
        }}
      />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }, { name: s.name, path: hub }, { name: `Paper ${num}`, path: url }])} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PastPapersNav className="w-fit max-w-full" />
          <PaperSearch compact className="w-full sm:w-[300px]" />
        </div>
        <div className="mt-8">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: hub }, { name: `Paper ${num}` }]} />
        </div>

        <header>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-foreground md:text-5xl">
            <span className="tabular-nums">
              {s.code} Paper {num}
            </span>{" "}
            past papers
          </h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">{lead}</p>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm tabular-nums text-muted-foreground">
            <li className="rounded-full border border-hairline px-3 py-1">
              {d.papers.length} question paper{d.papers.length === 1 ? "" : "s"}
            </li>
            <li className="rounded-full border border-hairline px-3 py-1">
              {d.series.length} exam series
            </li>
            <li className="rounded-full border border-hairline px-3 py-1">{d.firstYear === d.lastYear ? d.firstYear : `${d.firstYear} to ${d.lastYear}`}</li>
            {d.mcq && <li className="rounded-full border border-hairline px-3 py-1">Marked on screen</li>}
          </ul>
          {exam && timetable && (
            <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-muted-foreground">
              {EXAM_SERIES.name} exam date: <span className="font-semibold tabular-nums text-foreground">{dateLong(exam.date)}</span> ({componentCodes(exam).find((c) => c.startsWith(`${s.code}/`))}, zone 4).{" "}
              <Link prefetch={false} href={timetableHref(timetable)} className={quiet}>
                All {s.code} exam dates
              </Link>
            </p>
          )}
          <p className="mt-4 text-xs tabular-nums text-faint">
            Prepared by Hamza Teaches. Updated <time dateTime={updated}>{formatDate(updated)}</time>
          </p>
          {jump.length > 1 && (
            <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
              {jump.map((j) => (
                <a key={j.href} href={j.href} className={chip}>
                  {j.label}
                </a>
              ))}
            </nav>
          )}
        </header>

        <Section id="papers" title={`Every Paper ${num}, newest first`}>
          <div className="space-y-9">
            {years.map((y) => (
              <section key={y} aria-labelledby={`y-${y}`}>
                <h3 id={`y-${y}`} className="text-sm font-semibold tabular-nums text-faint">
                  {y}
                </h3>
                <ul className="mt-2 space-y-2">
                  {d.series
                    .filter((g) => g.x.y === y)
                    .map((g) => (
                      <li key={sessionKey(g.x)} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-x-6">
                        <Link prefetch={false} href={seriesHref(s.slug, g.x)} className="inline-flex min-h-11 items-center whitespace-nowrap text-base font-semibold text-foreground underline decoration-transparent sm:text-lg underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                          <span className="sm:hidden">
                            {SHORT[g.x.s]} {g.x.y}
                          </span>
                          <span className="hidden sm:inline">{sessionLabel(g.x)}</span>
                        </Link>
                        <span className="flex gap-1.5 sm:gap-2">
                          {g.papers.map((p) => (
                            <Link prefetch={false} key={p.key} href={paperHref(s.slug, p)} aria-label={`${cieCode(p)} question paper${p.ms ? " and mark scheme" : ""}`} className={`${chip} min-w-11 justify-center max-sm:px-0`}>
                              <span className="sm:hidden">{p.pv}</span>
                              <span className="hidden sm:inline">{cieCode(p)}</span>
                            </Link>
                          ))}
                        </span>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </Section>

        {d.marks.length > 0 && d.grade && (
          <Section
            id="grade-marks"
            title={`The ${d.grade} grade mark on Paper ${num}`}
            intro={
              d.sameTotal
                ? `Cambridge's minimum mark for grade ${d.grade} on all ${d.marks.length} papers, each out of ${d.sameTotal}.`
                : `Cambridge's minimum mark for grade ${d.grade} on all ${d.marks.length} papers. ${d.change && since ? `The paper went from ${d.change.total} marks to ${d.total} in ${since}` : "The paper's total has changed"}, so the lowest, the highest and the chart use the ${d.counted} papers out of ${d.total}.`
            }
          >
            {spread && (
              <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
                {edge(`Lowest ${d.grade} grade mark`, d.low)}
                {edge(`Highest ${d.grade} grade mark`, d.high)}
              </dl>
            )}
            {columns.length > 1 && (
              <div className="mt-10">
                <GradeMarkChart
                  columns={columns}
                  grade={d.grade}
                  label={`${s.code} Paper ${num}: the mark grade ${d.grade} needed in each exam series, ${columns[0].label} to ${columns.at(-1)!.label}`}
                />
              </div>
            )}
            <div className="mt-10">
              <Table
                caption={`${s.code} Paper ${num} grade ${d.grade} threshold by series and variant`}
                head={["Series", "Out of", ...d.variants.map((v) => `Variant ${v}`)]}
                rows={d.series
                  .filter((g) => g.marks.length > 0)
                  .map((g) => [
                    <Link prefetch={false} key="s" href={seriesHref(s.slug, g.x)} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                      {sessionLabel(g.x)}
                    </Link>,
                    g.marks[0].t.max,
                    ...d.variants.map((v) => {
                      const r = g.marks.find((o) => o.paper.pv.slice(-1) === v);
                      return r ? (
                        <Link prefetch={false} key={v} href={paperHref(s.slug, r.paper)} aria-label={`Paper ${r.paper.pv}, ${sessionLabel(g.x)}: grade ${d.grade} ${r.mark} out of ${r.t.max}`} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                          {r.mark}
                        </Link>
                      ) : (
                        ""
                      );
                    }),
                  ])}
              />
            </div>
            <p className="mt-3 max-w-[68ch] text-sm leading-relaxed text-faint">
              These marks are for Paper {num} on its own. Your final grade comes from all your papers added together.
            </p>
            {thresholds && (
              <p className="mt-5 text-base">
                <Link prefetch={false} href={`/grade-thresholds/${thresholds.slug}`} className={quiet}>
                  All {s.code} grade thresholds
                </Link>
              </p>
            )}
          </Section>
        )}

        {d.topics && (
          <Section
            id="topics"
            title={`Topics Paper ${num} tests most`}
            intro={`Counted from ${d.topics.questions.toLocaleString("en-GB")} Paper ${num} questions in ${d.topics.series} exam series. Each question counts once, under its main topic.`}
          >
            <ol className="grid gap-x-12 sm:grid-cols-2">
              {d.topics.rows.map(({ r, q, series }) => (
                <li key={r.subNum}>
                  <Link prefetch={false}
                    href={r.href}
                    className="group flex min-h-14 items-center justify-between gap-4 py-2.5 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    <span className="min-w-0 text-base font-semibold leading-snug text-foreground group-hover:text-muted-foreground">
                      <span className="mr-2 font-normal tabular-nums text-faint">{r.subNum}</span>
                      {r.subName}
                    </span>
                    <span className="shrink-0 text-right text-sm tabular-nums leading-snug text-muted-foreground">
                      <span className="block font-semibold text-foreground">
                        {q} question{q === 1 ? "" : "s"}
                      </span>
                      {series} of {d.topics!.series} series
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-base">
              <Link prefetch={false} href={`${hub}/most-repeated-topics`} className={quiet}>
                {d.topics.all > d.topics.rows.length ? `All ${d.topics.all} topics ranked` : "Most repeated topics"}
              </Link>
              <Link prefetch={false} href={`${hub}/topics`} className={quiet}>
                All {s.code} questions by topic
              </Link>
            </p>
          </Section>
        )}

        {report && (
          <Section id="examiners" title={`Where Paper ${num} lost marks in ${reportSeriesLabel(report.r.series)}`} intro="From my summary of Cambridge's examiner report for that series.">
            <div className="space-y-8">
              {report.sections.map(({ sec, index }) => (
                <div key={index}>
                  {report.sections.length > 1 && (
                    <h3 className="mb-3 text-base font-semibold tabular-nums text-foreground">
                      Paper{sec.variants.length > 1 ? "s" : ""} {sec.variants.length > 1 ? `${sec.variants.slice(0, -1).join(", ")} and ${sec.variants.at(-1)}` : sec.variants[0]}
                    </h3>
                  )}
                  <ul className="list-disc space-y-3 pl-5 text-lg leading-relaxed text-body marker:text-faint">
                    {sec.mistakes.slice(0, report.sections.length > 1 ? 3 : 6).map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-6 text-base">
              <Link prefetch={false} href={`${reportHref(report.r)}#paper-${report.sections[0].index + 1}`} className={quiet}>
                {s.code} examiner report, {reportSeriesLabel(report.r.series)}
              </Link>
            </p>
            {d.reports.length > 1 && (
              <>
                <h3 className="mt-10 text-base font-semibold text-foreground">Paper {num} in earlier reports</h3>
                <p className="mt-3 flex flex-wrap gap-2">
                  {d.reports.slice(1).map(({ r, sections }) => (
                    <Link prefetch={false} key={r.series} href={`${reportHref(r)}#paper-${sections[0].index + 1}`} aria-label={`${s.code} Paper ${num} in the ${reportSeriesLabel(r.series)} examiner report`} className={chip}>
                      {reportSeriesLabel(r.series)}
                    </Link>
                  ))}
                </p>
              </>
            )}
          </Section>
        )}

        <TrialBox
          from={`past-papers:${s.code}`}
          classes
          subject={s.subject}
          level={s.trialLevel}
          title="Marked your paper and lost marks you can't explain?"
          body={`That is what I fix in class: the exact ${s.short} questions you keep dropping marks on, with the mark scheme open. Start with one free lesson.`}
        />

        {guides.length > 0 && (
          <Section title={`My guides for Paper ${num}`}>
            <ul className="space-y-1">
              {guides.map((g) => (
                <li key={g.href}>
                  <Link prefetch={false} href={g.href} className="inline-flex min-h-11 items-center text-lg font-semibold leading-snug text-foreground underline decoration-transparent underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                    {g.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title={`Other ${s.code} papers`}>
          <p className="flex flex-wrap gap-2">
            {others.map((o) => (
              <Link prefetch={false} key={o.num} href={paperNumberHref(s.slug, o.num)} aria-label={`${s.code} Paper ${o.num} past papers`} className={chip}>
                Paper {o.num}
                {o.title ? <span className="ml-2 font-medium text-muted-foreground">{o.title}</span> : null}
              </Link>
            ))}
            {stage && (
              <Link prefetch={false} href={stageHref(s.slug, stage)} aria-label={`${stageName(s, stage)} past papers`} className={chip}>
                {stageName(s, stage)}
                <span className="ml-2 font-medium text-muted-foreground">{stagePapers(stage)}</span>
              </Link>
            )}
            <Link prefetch={false} href={hub} className={chip}>
              All {s.code} past papers
            </Link>
          </p>
          {siblings.length > 0 && (
            <>
              <h3 className="mt-10 text-base font-semibold text-foreground">
                Paper {num} in other {s.subject} syllabuses
              </h3>
              <p className="mt-3 flex flex-wrap gap-2">
                {siblings.map((o) => (
                  <Link prefetch={false} key={o.code} href={paperNumberHref(o.slug, num)} aria-label={`${o.name} Paper ${num} past papers`} className={chip}>
                    {o.level === "AS and A Level" ? "A Level" : o.level} {o.code}
                  </Link>
                ))}
              </p>
            </>
          )}
        </Section>

        <RelatedLinks chevron links={[...syllabusLinks(s.code, ["tool"]).slice(0, 4), ...(dates ? [dates] : []), ...syllabusLinks(s.code, ["tool"]).slice(4)]} max={8} />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
