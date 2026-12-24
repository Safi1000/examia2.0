import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { PaperSearch } from "@/components/past-papers/PaperSearch";
import { PastPapersNav } from "@/components/past-papers/Bits";
import { formatDate } from "@/lib/time";
import { PAPERS_UPDATED, PAST_PAPER_SYLLABI, cieCode, paperHref, seriesHref, sessionKey, sessionLabel, sessionsFor, type PaperSession, type PastPaperSyllabus } from "@/lib/past-papers";
import { absolute, breadcrumbLd } from "@/lib/seo";
import { allArticles } from "@/lib/blog";
import { reportHref, reportPublished, reportSeriesLabel } from "@/lib/examiner-reports";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import { paperNumberHref } from "@/lib/paper-number";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { componentCodes, dateLong, timetableForCode, timetableHref } from "@/lib/exam-timetable";
import { STAGES, hasStages, stageData, stageHref, stageName, stagePapers, type Stage, type StageMark } from "@/lib/stage";

const time = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);
/** Short series names, so a phone fits the series on one row. */
const SHORT: Record<PaperSession["s"], string> = { m: "Feb/March", s: "May/June", w: "Oct/Nov" };
/** The series letter of a threshold table's name: "June 2026" is the May/June series. */
const LETTER: Record<string, PaperSession["s"]> = { March: "m", June: "s", November: "w" };

const quiet =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-[6px] transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const chip =
  "inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-semibold tabular-nums text-foreground transition-colors duration-150 hover:bg-card-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** The AS Level papers (1 and 2) or the A2 papers (3 and 4) of one A Level syllabus, with the marks, topics and examiner notes for that half. */
export async function StagePage({ s, stage }: { s: PastPaperSyllabus; stage: Stage }) {
  const d = stageData(s, stage);
  const url = stageHref(s.slug, stage);
  const hub = `/past-papers/${s.slug}`;
  const name = stageName(s, stage);
  const other = STAGES.find((x) => x.id !== stage.id)!;
  const thresholds = THRESHOLD_PAGES.find((p) => p.code === s.code);
  const timetable = timetableForCode(s.code);
  const updated = [PAPERS_UPDATED, ...(d.report ? [reportPublished(d.report.r)] : [])].sort().at(-1)!;
  const years = [...new Set(d.series.map((g) => g.x.y))];
  const siblings = PAST_PAPER_SYLLABI.filter((o) => o.code !== s.code && hasStages(o));
  const o = d.overall;
  const articles = (await allArticles()).filter((a) => a.level === stage.articleLevel && a.code.includes(s.code)).slice(0, 8);

  const lead = `${name} is ${stagePapers(stage)} of Cambridge International AS and A Level ${s.subject} ${s.code}. ${stagePapers(other)} are the ${other.id === "as" ? "AS Level" : "A2"} papers.`;

  /** The series page for a threshold table's session ("June 2026"), when the library holds that series. */
  const seriesOf = (session: string) => {
    const [month, year] = session.split(" ");
    return sessionsFor(s.code).find((x) => x.s === LETTER[month] && x.y === Number(year) && d.series.some((g) => g.x === x)) ?? null;
  };
  // The papers whose raw mark Cambridge multiplies before adding (9706 Papers 1 and 2).
  const scaled = o ? o.t.factors.map((f, i) => (f === 1 ? null : i + 1)).filter((n): n is number => n !== null) : [];
  const weights = o
    ? o.t.factors.every((f) => f === 1)
      ? `The total of ${o.t.max} is ${o.t.papers.map((m, i) => `Paper ${i + 1} (${m})`).join(" plus ")}.`
      : `The total of ${o.t.max} is weighted: Cambridge scales the marks of ${scaled.length > 1 ? `Papers ${scaled.slice(0, -1).join(", ")} and ${scaled.at(-1)}` : `Paper ${scaled[0]}`} before adding ${o.t.papers.length === 2 ? "the two papers" : `all ${o.t.papers.length} papers`} together.`
    : "";
  const spread = o && o.low[0].mark !== o.high[0].mark;

  const jump = [
    { href: "#papers", label: "Papers" },
    ...(o ? [{ href: "#grade-marks", label: `Grade ${o.grade} marks` }] : []),
    ...(d.topics ? [{ href: "#topics", label: "Topics tested most" }] : []),
    ...(d.report ? [{ href: "#examiners", label: "Examiner report" }] : []),
    ...(d.exams.length ? [{ href: "#dates", label: "Exam dates" }] : []),
  ];

  const edge = (title: string, rows: StageMark[]) => {
    const r = rows[0];
    const x = seriesOf(r.session);
    return (
      <div>
        <dt className="flex items-center gap-2.5 text-base text-muted-foreground">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gold" />
          {title}
        </dt>
        <dd className="mt-2">
          <span className="text-5xl font-bold leading-none tracking-tight tabular-nums text-foreground">{r.mark}</span>{" "}
          <span className="text-lg tabular-nums text-muted-foreground">out of {r.max}</span>
          <span className="mt-3 block text-base leading-relaxed text-muted-foreground">
            {x ? (
              <Link prefetch={false} href={seriesHref(s.slug, x)} className={quiet}>
                {r.session}
              </Link>
            ) : (
              r.session
            )}
            , variant {r.variant}
            {rows.length > 1 ? `, and ${rows.length - 1} other table${rows.length > 2 ? "s" : ""}` : ""}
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
          name: `${name} past papers (${s.code} ${stagePapers(stage)})`,
          url: absolute(url),
          about: s.subject,
          inLanguage: "en",
          isAccessibleForFree: true,
          dateModified: updated,
          isPartOf: { "@type": "CollectionPage", name: `${s.name} past papers`, url: absolute(hub) },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: d.papers.length,
            itemListElement: d.papers.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: `${cieCode(p)} ${s.subject} question paper${p.ms ? " and mark scheme" : ""}`, url: absolute(paperHref(s.slug, p)) })),
          },
        }}
      />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }, { name: s.name, path: hub }, { name: name, path: url }])} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PastPapersNav className="w-fit max-w-full" />
          <PaperSearch compact className="w-full sm:w-[300px]" />
        </div>
        <div className="mt-8">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: hub }, { name: stage.word }]} />
        </div>

        <header>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-foreground md:text-5xl">{name} past papers</h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">{lead}</p>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm tabular-nums text-muted-foreground">
            <li className="rounded-full border border-hairline px-3 py-1">{d.papers.length} question papers</li>
            <li className="rounded-full border border-hairline px-3 py-1">{d.series.length} exam series</li>
            <li className="rounded-full border border-hairline px-3 py-1">{d.firstYear === d.lastYear ? d.firstYear : `${d.firstYear} to ${d.lastYear}`}</li>
          </ul>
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

        <Section title={`The ${d.numbers.length === 2 ? "two " : ""}${stage.word} papers`}>
          <dl className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {d.numbers.map((n) => {
              const lo = n.low[0];
              const hi = n.high[0];
              return (
                <div key={n.num}>
                  <dt className="text-xl font-bold leading-snug text-foreground">
                    <span className="block text-sm font-semibold tabular-nums text-faint">Paper {n.num}</span>
                    {n.title ?? `Paper ${n.num}`}
                  </dt>
                  <dd className="mt-2 space-y-1 text-base leading-relaxed text-muted-foreground">
                    {n.minutes && n.total ? (
                      <p>
                        {time(n.minutes)}, out of {n.total}
                      </p>
                    ) : null}
                    {n.grade && lo && hi ? (
                      <p className="tabular-nums">
                        Grade {n.grade} has needed {lo.mark === hi.mark ? lo.mark : `${lo.mark} to ${hi.mark}`} out of {lo.t.max}
                      </p>
                    ) : null}
                    <p className="pt-2">
                      <Link prefetch={false} href={paperNumberHref(s.slug, n.num)} className={quiet}>
                        All {n.papers.length} Paper {n.num} papers
                      </Link>
                    </p>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>

        <Section id="papers" title={`Every ${stage.word} paper, newest first`}>
          <div className="space-y-9">
            {years.map((y) => (
              <section key={y} aria-labelledby={`y-${y}`}>
                <h3 id={`y-${y}`} className="text-sm font-semibold tabular-nums text-faint">
                  {y}
                </h3>
                <ul className="mt-2 space-y-4 sm:space-y-2">
                  {d.series
                    .filter((g) => g.x.y === y)
                    .map((g) => (
                      <li key={sessionKey(g.x)} className="grid items-center gap-x-6 sm:grid-cols-[13.5rem_minmax(0,1fr)]">
                        <Link prefetch={false} href={seriesHref(s.slug, g.x)} className="inline-flex min-h-11 items-center whitespace-nowrap text-base font-semibold text-foreground underline decoration-transparent underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:text-lg">
                          <span className="sm:hidden">
                            {SHORT[g.x.s]} {g.x.y}
                          </span>
                          <span className="hidden sm:inline">{sessionLabel(g.x)}</span>
                        </Link>
                        <span className="flex flex-wrap gap-x-7 gap-y-2">
                          {g.groups.map((n) => (
                            <span key={n.num} className="flex items-center gap-1.5 sm:gap-2">
                              <span className="mr-1 whitespace-nowrap text-sm text-faint">Paper {n.num}</span>
                              {n.papers.map((p) => (
                                <Link prefetch={false} key={p.key} href={paperHref(s.slug, p)} aria-label={`${cieCode(p)} question paper${p.ms ? " and mark scheme" : ""}`} className={`${chip} min-w-11 justify-center px-0 sm:px-3`}>
                                  {p.pv}
                                </Link>
                              ))}
                            </span>
                          ))}
                        </span>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </Section>

        {o && (
          <Section
            id="grade-marks"
            title={`The mark for grade ${o.grade} at ${stage.qualification}`}
            intro={`Cambridge's minimum total for grade ${o.grade} in ${s.code}, out of ${o.t.max}, in each series and variant. ${stage.id === "a2" ? `It counts all ${o.t.papers.length} papers, Papers 1 to ${o.t.papers.length}.` : weights}`}
          >
            {spread && (
              <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
                {edge(`Lowest total for grade ${o.grade}`, o.low)}
                {edge(`Highest total for grade ${o.grade}`, o.high)}
              </dl>
            )}
            <div className="mt-10">
              <Table
                caption={`${s.code} ${stage.qualification} grade ${o.grade} threshold by series and variant, out of ${o.t.max}`}
                head={["Series", ...o.variants.map((v) => `Variant ${v}`)]}
                rows={o.sessions.map((session) => {
                  const x = seriesOf(session);
                  return [
                    x ? (
                      <Link prefetch={false} key="s" href={seriesHref(s.slug, x)} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                        {session}
                      </Link>
                    ) : (
                      session
                    ),
                    ...o.variants.map((v) => o.marks.find((m) => m.session === session && m.variant === v)?.mark ?? ""),
                  ];
                })}
              />
            </div>
            {stage.id === "a2" && <p className="mt-3 max-w-[68ch] text-sm leading-relaxed text-faint">{weights}</p>}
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
            title={`Topics the ${stage.word} papers test most`}
            intro={`Counted from ${d.topics.questions.toLocaleString("en-GB")} ${d.topics.nums.length > 1 ? `Paper ${d.topics.nums.join(" and Paper ")}` : `Paper ${d.topics.nums[0]}`} questions. Each question counts once, under its main topic.${
              d.topics.nums.length < d.numbers.length ? ` Paper ${d.numbers.map((n) => n.num).filter((n) => !d.topics!.nums.includes(n)).join(" and ")} questions are not sorted by topic.` : ""
            }`}
          >
            <ol className="grid gap-x-12 sm:grid-cols-2">
              {d.topics.rows.map(({ r, q, by }) => (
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
                      {by.length > 1
                        ? by.map((b) => (
                            <span key={b.num} className="block">
                              Paper {b.num}: {b.q}
                            </span>
                          ))
                        : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-base">
              <Link prefetch={false} href={`${hub}/most-repeated-topics`} className={quiet}>
                Most repeated {s.code} topics, ranked
              </Link>
              <Link prefetch={false} href={`${hub}/topics`} className={quiet}>
                All {s.code} questions by topic
              </Link>
            </p>
          </Section>
        )}

        {d.report && (
          <Section id="examiners" title={`Where ${stage.word} marks were lost in ${reportSeriesLabel(d.report.r.series)}`} intro="From my summary of Cambridge's examiner report for that series.">
            <div className="space-y-8">
              {d.report.sections.map(({ sec, index }) => (
                <div key={index}>
                  <h3 className="mb-3 text-base font-semibold tabular-nums text-foreground">
                    Paper{sec.variants.length > 1 ? "s" : ""} {sec.variants.length > 1 ? `${sec.variants.slice(0, -1).join(", ")} and ${sec.variants.at(-1)}` : sec.variants[0]}
                  </h3>
                  <ul className="list-disc space-y-3 pl-5 text-lg leading-relaxed text-body marker:text-faint">
                    {sec.mistakes.slice(0, 3).map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-6 text-base">
              <Link prefetch={false} href={`${reportHref(d.report.r)}#paper-${d.report.sections[0].index + 1}`} className={quiet}>
                {s.code} examiner report, {reportSeriesLabel(d.report.r.series)}
              </Link>
            </p>
          </Section>
        )}

        {d.exams.length > 0 && (
          <Section id="dates" title={`${stage.word} exam dates, ${EXAM_SERIES.name}`} intro="Zone 4 dates, the zone Pakistan sits, from Cambridge's final timetable.">
            <ul className="space-y-5">
              {d.exams.map((e) => (
                <li key={e.codes} className="grid gap-x-6 sm:grid-cols-[17rem_minmax(0,1fr)] sm:items-baseline">
                  <span className="text-lg font-semibold tabular-nums text-foreground">{dateLong(e.date)}</span>
                  <span className="text-base tabular-nums text-muted-foreground">
                    Paper {e.paper} ({componentCodes(e).join(", ")}), {time(e.minutes)}
                  </span>
                </li>
              ))}
            </ul>
            {timetable && (
              <p className="mt-6 text-base">
                <Link prefetch={false} href={timetableHref(timetable)} className={quiet}>
                  All {s.code} exam dates for {EXAM_SERIES.name}
                </Link>
              </p>
            )}
          </Section>
        )}

        <TrialBox
          from={`past-papers:${s.code}`}
          classes
          subject={s.subject}
          level={stage.articleLevel}
          title="Marked your paper and lost marks you can't explain?"
          body={`That is what I fix in class: the exact ${s.short} questions you keep dropping marks on, with the mark scheme open. Start with one free lesson.`}
        />

        {articles.length > 0 && (
          <Section title={`My ${name} guides`}>
            <ul className="space-y-1">
              {articles.map((a) => (
                <li key={a.slug}>
                  <Link prefetch={false} href={`/blog/${a.slug}`} className="inline-flex min-h-11 items-center text-lg font-semibold leading-snug text-foreground underline decoration-transparent underline-offset-[6px] transition-colors duration-150 hover:decoration-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title={`Other ${s.code} papers`}>
          <p className="flex flex-wrap gap-2">
            <Link prefetch={false} href={stageHref(s.slug, other)} aria-label={`${stageName(s, other)} past papers`} className={chip}>
              {stageName(s, other)}
              <span className="ml-2 font-medium text-muted-foreground">{stagePapers(other)}</span>
            </Link>
            <Link prefetch={false} href={hub} className={chip}>
              All {s.code} past papers
            </Link>
          </p>
          {siblings.length > 0 && (
            <>
              <h3 className="mt-10 text-base font-semibold text-foreground">{stage.word} papers in other subjects</h3>
              <p className="mt-3 flex flex-wrap gap-2">
                {siblings.map((x) => (
                  <Link prefetch={false} key={x.code} href={stageHref(x.slug, stage)} aria-label={`${stageName(x, stage)} past papers`} className={chip}>
                    {stageName(x, stage)} {x.code}
                  </Link>
                ))}
              </p>
            </>
          )}
        </Section>

        <RelatedLinks chevron links={syllabusLinks(s.code, ["tool"])} max={7} />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
