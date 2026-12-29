import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/JsonLd";
import { GradePredictor } from "@/components/landing/GradePredictor";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { Crumbs, QuietClassLine, Section } from "@/components/study/StudyBits";
import { YourResult } from "@/components/study/YourResult";
import { EstimateSection } from "@/components/thresholds/EstimateTable";
import { DATES, resultsDayNow } from "../../results-day/rules";
import { ScrollTable as Table } from "./ScrollTable";
import "@/components/landing/public-calm.css";
import { PRIVATE_LINKS, RESULTS_LINK, RelatedLinks, seriesLink, syllabusLinksWithPapers, type RelatedLink } from "@/components/study/RelatedLinks";
import { breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { fitDescription } from "@/lib/topic-seo";
import { resultData } from "@/lib/my-result-data";
import { estimateFor } from "@/lib/threshold-estimates";
import {
  THRESHOLD_PAGES,
  averagePct,
  gradeShown,
  gradesOf,
  marchVariant,
  pct,
  pendingOf,
  rank,
  safeTargets,
  seriesNamed,
  seriesSpan,
  sessionsOf,
  spread,
  thresholdPage,
  type Session,
} from "@/lib/threshold-pages";

/**
 * Syllabuses whose papers change size for 2027 exams: the percentages still
 * guide you, but the per-paper split uses today's paper sizes.
 */
const CHANGES_2027: Record<string, { note: string; href: string }> = {
  "2281": {
    note: "From 2027, Paper 1 is out of 40 and Paper 2 out of 80, so use the percentage column as your target; the paper split below uses the 2026 papers.",
    href: "/blog/o-level-economics-2281-syllabus-2027-changes",
  },
  "0452": {
    note: "From 2027, Paper 1 is out of 40, so use the percentage column as your target; the paper split below uses the 2026 papers.",
    href: "/past-papers/2027-changes",
  },
  "0455": {
    note: "From 2027, Paper 1 has 40 questions instead of 30, so use the percentage column as your target; the paper split below uses the 2026 papers.",
    href: "/blog/o-level-igcse-economics-paper-1-mcq-tips",
  },
  "0450": {
    note: "IGCSE Business Studies 0450 is replaced by IGCSE Business 0264 for 2027 exams. These are the last 0450 thresholds, and the best guide to 0264 until Cambridge publishes its first.",
    href: "/blog/igcse-o-level-business-application-marks",
  },
  "7115": {
    note: "O Level Business Studies 7115 is replaced by O Level Business 7081 from June 2027. These are the last 7115 thresholds, and the best guide to 7081 until Cambridge publishes its first.",
    href: "/blog/igcse-business-0264-o-level-7081-changes-2027-parents",
  },
  "7707": {
    note: "From 2027, Paper 1 is out of 40, so use the percentage column as your target; the paper split below uses the 2026 papers.",
    href: "/blog/o-level-accounting-7707-syllabus-2027",
  },
};

/** Business syllabuses renamed for 2027 exams. */
const NEW_CODES: Record<string, string> = { "0450": "0264", "7115": "7081" };

/**
 * The snippet opens with the real headline number for the latest session (the
 * A* minimum where the syllabus has one, else the top grade), then what else
 * the page holds. 140 to 158 characters.
 */
function thresholdDescription(p: NonNullable<ReturnType<typeof thresholdPage>>): string {
  const s = p.syllabuses.find((x) => gradesOf(x)[0] === "A*") ?? p.syllabuses[0];
  const latest = sessionsOf(s)[0];
  const oldest = sessionsOf(s).at(-1);
  const renamed = NEW_CODES[p.code] ? ` (now ${NEW_CODES[p.code]})` : "";
  const fallback = `Official Cambridge ${p.name}${renamed} grade thresholds, ${oldest} to ${latest}, every variant, and the marks you need for an A* or A in 2027.`;
  const range = (x: (typeof p.syllabuses)[number], gr: string, withMax: boolean) => {
    const a = spread(x, sessionsOf(x)[0], gr);
    if (!a) return null;
    const marks = a.low.min === a.high.min ? `${a.low.min}` : `${a.low.min} to ${a.high.min}`;
    return withMax ? `${marks} out of ${a.low.max}` : marks;
  };
  // Code, the word "grade thresholds" and the session first (students search
  // "9609 threshold 2026", "9609 may june 2026 threshold"), then the top two
  // marks. AS Level searches land here too, so the AS top grade is named.
  const top = gradesOf(s)[0];
  const first = range(s, top, true);
  if (!first) return fitDescription([fallback]);
  const as = p.syllabuses.find((x) => x !== s && x.qualification === "AS Level" && sessionsOf(x)[0] === latest);
  const asTop = as ? range(as, gradesOf(as)[0], true) : null;
  const second = gradesOf(s)[1] ? range(s, gradesOf(s)[1], false) : null;
  const shownTop = gradeShown(s.qualification, top);
  const lead = `${p.code} grade thresholds ${latest}:`;
  const numbers =
    as && asTop
      ? `${s.qualification} ${shownTop} needed ${first}, ${as.qualification} ${gradeShown(as.qualification, gradesOf(as)[0])} needed ${asTop}.`
      : second
        ? `${shownTop} needed ${first}, ${gradeShown(s.qualification, gradesOf(s)[1])} needed ${second}.`
        : `${shownTop} needed ${first}.`;
  const head = `${lead} ${numbers}`;
  // Only the series in the data are promised (not every series since the oldest).
  const n = sessionsOf(s).length;
  return fitDescription([
    `${head} Every grade by variant for ${n} exam series, plus 2027 target marks.`,
    `${head} Every grade by variant for ${n} exam series.`,
    `${head} Every grade by variant.`,
    head,
  ]);
}

/**
 * "Why are economics grade thresholds so high?", answered only from the
 * tables: the average A minimum against the other subjects at the same level
 * in the same session. Returns null unless economics really is the highest.
 */
function economicsFaq(p: NonNullable<ReturnType<typeof thresholdPage>>): { q: string; a: string } | null {
  if (p.subject !== "Economics") return null;
  const s = p.syllabuses.find((x) => x.qualification !== "AS Level") ?? p.syllabuses[0];
  const latest = sessionsOf(s)[0];
  const mine = averagePct(s, latest, "A");
  if (mine === null) return null;
  const rivals = THRESHOLD_PAGES.filter((o) => o.subject !== "Economics" && o.level === p.level)
    .map((o) => {
      const r = o.syllabuses.find((x) => x.qualification === s.qualification);
      const v = r ? averagePct(r, latest, "A") : null;
      return v === null || !r ? null : { name: `${r.qualification} ${o.subject === "Business" && r.qualification !== "A Level" ? "Business Studies" : o.subject} ${o.code}`, v };
    })
    .filter((x): x is { name: string; v: number } => x !== null);
  if (!rivals.length || rivals.some((r) => r.v >= mine)) return null;
  const list = rivals.map((r) => `${r.v}% in ${r.name}`);
  const against = list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  return {
    q: "Why are economics grade thresholds so high?",
    a: `They are higher than in the other subjects on this site. In ${latest} the average minimum for an A in ${s.qualification} Economics ${p.code} was ${mine}% of the total, against ${against}. Cambridge sets each threshold after marking, so it follows how the papers worked out rather than a fixed percentage. A high threshold means every lost mark counts for more.`,
  };
}

const quiet =
  "font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const levelId = (q: string) => q.toLowerCase().replace(" ", "-");

type Page = NonNullable<ReturnType<typeof thresholdPage>>;

/**
 * The answer people search for, first on the page: the A* and A minimums
 * (AS Level: a) in the latest series, A Level before AS Level.
 */
function topAnswerOf(p: Page) {
  const latest = sessionsOf(p.syllabuses[0])[0];
  const rows = [...p.syllabuses]
    .sort((x, y) => rank(x.qualification) - rank(y.qualification))
    .flatMap((s) => {
      const own = sessionsOf(s)[0];
      return gradesOf(s)
        .filter((gr) => gr === "A*" || gr === "A")
        .map((gr) => {
          const a = spread(s, own, gr);
          if (!a) return null;
          const shown = gradeShown(s.qualification, gr);
          const who = p.syllabuses.length > 1 ? `${s.qualification} grade ${shown}` : `Grade ${shown}`;
          const marks =
            a.low.min === a.high.min
              ? `${a.low.min} out of ${a.low.max} (${pct(a.low.min, a.low.max)}%)`
              : `${a.low.min} to ${a.high.min} out of ${a.low.max} (${pct(a.low.min, a.low.max)}% to ${pct(a.high.min, a.high.max)}%)`;
          return { label: own === latest ? who : `${who}, ${own}`, marks };
        })
        .filter((r): r is { label: string; marks: string } => r !== null);
    });
  return { latest, rows };
}

/** Made again every hour, so on results day "not out yet" goes by itself. */
export const revalidate = 3600;
/** A quiet "show more". What is inside stays in the page's HTML. */
function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mt-6">
      <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
        {label}
        <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 text-faint transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 8 5 5 5-5" />
        </svg>
      </summary>
      {children}
    </details>
  );
}

export const dynamicParams = false;
export function generateStaticParams() {
  return THRESHOLD_PAGES.map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = thresholdPage((await params).slug);
  if (!p) return {};
  const latest = sessionsOf(p.syllabuses[0])[0];
  const renamed = NEW_CODES[p.code];
  // Code, series and year first: students search "9609 threshold 2026" and "9609 may june 2026 threshold".
  const series = String(latest).replace("June", "May/June").replace("November", "Oct/Nov").replace("March", "Feb/March");
  const who = `${p.level === "AS and A Level" ? "A Level" : p.level} ${p.subject}`;
  const head = `${p.code} Grade Thresholds ${series}`;
  const tries = renamed
    ? [`${head}: ${p.subject} (now ${renamed})`, `${head} (now ${renamed})`]
    : [`${head}: ${who} A* Marks`, `${head}: ${who}`, `${head}: ${p.subject}`];
  const title = fitTitle(tries.find((x) => x.length <= 60) ?? head);
  const description = thresholdDescription(p);
  const url = `/grade-thresholds/${p.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  };
}

export default async function ThresholdSyllabusPage({ params }: Props) {
  const p = thresholdPage((await params).slug);
  if (!p) notFound();
  const others = THRESHOLD_PAGES.filter((o) => o.slug !== p.slug && (o.level === p.level || o.subject === p.subject));
  const topAnswer = topAnswerOf(p);
  const day = resultsDayNow(new Date());
  const pending = pendingOf(p, day);
  const mine = resultData(p.code);
  // Before results the estimate comes first. Once it has a score, the student's own marks do.
  const estimate = estimateFor(p.code);
  const estimates = estimate && <EstimateSection code={p.code} estimate={estimate} resultsOut={!pending || pending.out} />;
  const scored = !!estimate?.score.of;

  // The six that matter first; the rest stay on the page under "More for".
  const explained = { href: "/blog/a-level-a-star-marks-9706-9708-9609", label: "Why there is no fixed percentage for an A" };
  const all = [...syllabusLinksWithPapers(p.code, ["thresholds"]), RESULTS_LINK, explained, ...PRIVATE_LINKS].filter((l, i, a) => a.findIndex((x) => x.href === l.href) === i);
  const first = [/^\/past-papers\/[^/]+$/, /^\/past-papers\/[^/]+\/topics$/, /^\/syllabus\/[^/]+$/, /^\/tools\/formula-sheet\//, /^\/results-day$/, /^\/blog\//]
    .map((re) => all.find((l) => re.test(l.href)))
    .filter((l): l is RelatedLink => !!l);
  const rest = all.filter((l) => !first.includes(l));

  // Plain answers to the questions students search, built from the tables.
  const faq = p.syllabuses.flatMap((s) => {
    const latest = sessionsOf(s)[0];
    const top = gradesOf(s)[0];
    const pass = s.qualification === "AS Level" ? "c" : s.qualification === "A Level" ? "C" : "C";
    const a = spread(s, latest, top);
    const c = spread(s, latest, pass === "c" ? "c" : "C");
    const label = `${s.qualification} ${s.subject} ${s.code}`;
    const out: Array<{ q: string; a: string }> = [];
    if (a)
      out.push({
        q: `What mark did you need for grade ${gradeShown(s.qualification, top)} in ${label} in ${latest}?`,
        a:
          a.low.min === a.high.min
            ? `${a.low.min} out of ${a.low.max} (${pct(a.low.min, a.low.max)}%).`
            : `Between ${a.low.min} and ${a.high.min} out of ${a.low.max} (${pct(a.low.min, a.low.max)}% to ${pct(a.high.min, a.high.max)}%), depending on your paper variant. The lowest was variant ${a.low.variant}, the highest variant ${a.high.variant}.`,
      });
    if (c)
      out.push({
        q: `What mark did you need for grade ${gradeShown(s.qualification, pass)} in ${label} in ${latest}?`,
        a:
          c.low.min === c.high.min
            ? `${c.low.min} out of ${c.low.max} (${pct(c.low.min, c.low.max)}%).`
            : `Between ${c.low.min} and ${c.high.min} out of ${c.low.max} (${pct(c.low.min, c.low.max)}% to ${pct(c.high.min, c.high.max)}%), depending on the variant.`,
      });
    return out;
  });
  const econ = economicsFaq(p);
  if (econ) faq.push(econ);
  if (pending)
    faq.push({
      q: `When are the ${pending.name} grade thresholds for ${p.code} out?`,
      a: pending.out
        ? `${pending.name} results are out, but the table for ${p.code} is not on this page yet. Cambridge publishes it on its own grade threshold page. Until it is here, the ${topAnswer.latest} tables above are the newest.`
        : `${pending.text} Cambridge publishes grade thresholds after each exam series, and they go on this page as soon as it does. Until then, the ${topAnswer.latest} tables above are the latest.`,
    });
  faq.push(
    {
      q: "Why are the thresholds different for each variant?",
      a: "Each variant is a different set of question papers. Cambridge sets the minimum marks after marking, so a harder variant gets lower thresholds and an easier one higher. Your variant is the second digit of your paper code, for example 12 or 22 is variant 2.",
    },
    {
      q: "When will the May / June 2027 thresholds come out?",
      a: `Cambridge publishes each session's thresholds after the series, never before the exams. Until then, use the targets table above. It shows the highest minimum for each grade in the ${seriesSpan(p.syllabuses[0])}. It is a guide, not a promise, because Cambridge sets new thresholds every time.`,
    },
  );

  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Grade thresholds", path: "/grade-thresholds" },
          { name: p.name, path: `/grade-thresholds/${p.slug}` },
        ])}
      />
      <JsonLd data={faqLd(faq)} />

      <article className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop code={p.code} place="grades" />
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Grade thresholds", href: "/grade-thresholds" }, { name: p.name }]} />
        <h1 className="mt-8 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{p.name} grade thresholds{NEW_CODES[p.code] ? ` (now ${NEW_CODES[p.code]})` : ""}</h1>

        {topAnswer.rows.length > 0 && (
          <div className="pc-surface mt-8 rounded-card p-5 sm:p-6">
            <p className="text-sm font-semibold text-muted-foreground">Latest series: {topAnswer.latest}</p>
            <dl className="mt-3 space-y-3">
              {topAnswer.rows.map((r) => (
                <div key={r.label}>
                  <dt className="text-base font-semibold text-muted-foreground">{r.label}</dt>
                  <dd className="text-xl font-semibold leading-snug tabular-nums text-foreground">{r.marks}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-faint">Lowest to highest across paper variants. Your variant is the second digit of your paper code.</p>
            <a href="#your-paper" className="mt-4 inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              Find your exact paper
            </a>
          </div>
        )}

        {pending && (
          <p className="mt-6 max-w-[68ch] text-base leading-relaxed text-muted-foreground">
            {pending.out ? (
              <>
                <span className="font-semibold text-foreground">{pending.name} results are out.</span> The table for {p.code} is not on this page yet. Look on{" "}
                <a href={pending.list} rel="noopener" className={quiet}>
                  Cambridge&apos;s list
                </a>
                .
              </>
            ) : (
              <>
                <span className="font-semibold text-foreground">{pending.name} thresholds: not out yet.</span> {pending.text} They go on this page as soon as Cambridge
                publishes them. Checked {pending.checked} against{" "}
                <a href={pending.source} rel="noopener" className={quiet}>
                  Cambridge&apos;s key dates (PDF)
                </a>
                .
              </>
            )}
          </p>
        )}

        {!scored && estimates}

        {mine && (
          <Section id="your-paper" title="Your exact paper">
            <YourResult data={mine} remember remarkSeries={day >= DATES.resultsALevel && day <= DATES.remark ? DATES.series : null} />
          </Section>
        )}

        {scored && estimates}

        {p.syllabuses.length > 1 && (
          <p className="mt-16 flex flex-wrap items-center gap-x-6 text-base text-muted-foreground">
            Every table:
            {p.syllabuses.map((s) => (
              <a key={s.qualification} href={`#${levelId(s.qualification)}`} className={`inline-flex min-h-11 items-center ${quiet}`}>
                {s.qualification}
              </a>
            ))}
          </p>
        )}

        {p.syllabuses.map((s, i) => {
          const grades = gradesOf(s);
          const targets = safeTargets(s);
          const g = (x: string) => gradeShown(s.qualification, x);
          const seriesTable = (sess: Session) => {
            const vs = Object.entries(s.sessions[sess]!.variants).sort(([x], [y]) => x.localeCompare(y));
            const papers = seriesLink(p.code, sess);
            return (
              <div key={sess}>
                <h3 className="mb-2 flex flex-wrap items-center gap-x-3 text-lg font-semibold text-foreground">
                  {sess}{" "}
                  <a href={s.sessions[sess]!.source} className="inline-flex min-h-11 items-center text-sm font-normal text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground" rel="noopener">
                    Official table (PDF)
                  </a>
                  {papers && (
                    <Link prefetch={false} href={papers.href} aria-label={papers.label} className="inline-flex min-h-11 items-center text-sm font-normal text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground">
                      The papers
                    </Link>
                  )}
                </h3>
                <Table
                  caption={`${sess} thresholds`}
                  head={["Variant", "Out of", ...grades.map(g)]}
                  rows={vs.map(([v, set]) => [`Variant ${v}`, set.max, ...grades.map((gr) => set.thresholds[gr] ?? "")])}
                />
              </div>
            );
          };
          return (
            <div key={s.qualification}>
              {p.syllabuses.length > 1 && (
                <h2 id={levelId(s.qualification)} className={`scroll-mt-24 text-3xl font-bold text-foreground ${i === 0 ? "mt-10" : "mt-20"}`}>{s.qualification}</h2>
              )}

              <Section
                title={`Marks to aim for in 2027${p.syllabuses.length > 1 ? ` (${s.qualification})` : ""}`}
                intro={
                  <>
                    <p>
                      Cambridge sets a new minimum for each grade every series. Each total here is the highest it has been in the{" "}
                      {sessionsOf(s).length} exam series on this page: {seriesNamed(s)}. It was enough in every variant of all {sessionsOf(s).length}
                      {s.qualification === "A Level" ? " if you sat all your papers in one series" : ""}. The paper columns split it evenly.
                    </p>
                    {s.qualification === "A Level" && (
                      <p className="mt-3">
                        If you carry your AS result forward, Cambridge uses a different row of its table, and that total can be higher. Look for your
                        papers in the official PDF for your series.
                      </p>
                    )}
                  </>
                }
              >
                {CHANGES_2027[s.code] && (
                  <p className="pc-surface mb-4 rounded-tile px-4 py-3 text-base leading-relaxed text-muted-foreground">
                    {CHANGES_2027[s.code].note}{" "}
                    <Link prefetch={false} href={CHANGES_2027[s.code].href} className="font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                      What changes in 2027
                    </Link>
                    .
                  </p>
                )}
                <Table
                  caption="Target totals"
                  head={["Grade", `Total out of ${s.max}`, "Percentage", ...s.papers.map((m, i) => `Paper ${i + 1} (/${m})`)]}
                  rows={targets.map((t) => [g(t.grade), t.safe, `${t.percent}%`, ...t.perPaper])}
                />
              </Section>

              <Section title="How the thresholds have moved" intro={<p>Average minimum across all variants, as a percentage of the total.</p>}>
                <Table
                  caption="Average threshold by session"
                  head={["Session", ...grades.slice(0, s.qualification === "AS Level" ? 5 : 5).map(g)]}
                  rows={sessionsOf(s).map((sess) => [sess, ...grades.slice(0, 5).map((gr) => {
                    const v = averagePct(s, sess, gr);
                    return v === null ? "" : `${v}%`;
                  })])}
                />
              </Section>

              <Section title="Every variant, every session" intro={
                  <p>
                    Minimum weighted total for each grade, exactly as Cambridge published it. Each row is one variant for every paper.
                    {marchVariant(s) ? ` The March tables have variant ${marchVariant(s)} only.` : ""}
                    {s.qualification === "O Level" ? " Cambridge has no March tables for O Level." : ""}
                  </p>
                }
              >
                <div className="space-y-8">{sessionsOf(s).slice(0, 2).map(seriesTable)}</div>
                {sessionsOf(s).length > 2 && (
                  <More label={`Older series, back to ${sessionsOf(s).at(-1)}`}>
                    <div className="space-y-8 pt-4">{sessionsOf(s).slice(2).map(seriesTable)}</div>
                  </More>
                )}
              </Section>

              <Section
                title="How your total is worked out"
                intro={
                  <p>
                    {s.factors.every((f) => f === 1)
                      ? `Your paper marks are simply added together: ${s.papers.map((m, i) => `Paper ${i + 1} out of ${m}`).join(", ")}, ${s.max} in total.`
                      : `Cambridge scales your raw paper marks into a weighted total out of ${s.max} before comparing it with the thresholds. On these tables, ${s.papers
                          .map((m, i) => (s.factors[i] === 1 ? `a mark on Paper ${i + 1} (out of ${m}) counts as 1` : `a mark on Paper ${i + 1} (out of ${m}) counts as about ${s.factors[i].toFixed(2)}`))
                          .join(", and ")}. The predictor below takes your raw marks and does the scaling for you.`}
                  </p>
                }
              >
                {null}
              </Section>
            </div>
          );
        })}

        <Section id="calculator" title="Marks from a mock or an older paper" intro={<p>Type your marks and see the grade they would have got.</p>}>
          <GradePredictor initial={{ subject: p.syllabuses[0].subject, qual: p.syllabuses[0].qualification }} />
        </Section>

        <QuietClassLine subject={p.subject} level={p.level} />

        <Section title="Questions students ask">
          <FaqList items={faq} />
        </Section>

        <section aria-labelledby="about-gt" className="mt-12 border-t border-hairline pt-6">
          <h2 id="about-gt" className="text-sm font-semibold text-muted-foreground">About these thresholds</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">
            The official Cambridge minimum marks for every grade and paper variant, for {seriesNamed(p.syllabuses[0])}. The targets table
            shows the highest of those minimums for each grade. Cambridge sets new thresholds after every series, so a target is a guide for
            2027, not a promise.
          </p>
        </section>

        <RelatedLinks links={first} chevron />
        {rest.length > 0 && (
          <More label={`More for ${p.code}`}>
            <ul className="pt-1">
              {rest.map((l) => (
                <li key={l.href}>
                  <Link prefetch={false} href={l.href} className="flex min-h-12 items-center py-2 text-base font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </More>
        )}

        <Section title="Other syllabuses">
          <ul className="pc-surface divide-y divide-hairline overflow-hidden rounded-card">
            {others.map((o) => (
              <li key={o.slug}>
                <Link prefetch={false} href={`/grade-thresholds/${o.slug}`} className="row-link flex min-h-14 items-center px-5 py-3 text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold">
                  {o.name} grade thresholds
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </article>
    </MarketingShell>
  );
}
