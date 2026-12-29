import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import { Crumbs, Section } from "@/components/study/StudyBits";
import { PRIVATE_LINKS, RESULTS_LINK, RelatedLinks } from "@/components/study/RelatedLinks";
import { NEXT_SESSION, SESSIONS, THRESHOLDS } from "@/lib/grade-thresholds";
import { breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { resultsDayNow } from "../results-day/rules";
import { estimateScore } from "@/lib/threshold-estimates";
import { THRESHOLD_PAGES, gradeShown, gradesOf, pct, sessionsOf, spread } from "@/lib/threshold-pages";
import "@/components/landing/public-calm.css";

/** The year of the newest series held, so the title moves on by itself on results day. */
const NEWEST_YEAR = Math.max(...THRESHOLD_PAGES.flatMap((p) => p.syllabuses.flatMap((s) => sessionsOf(s).map((x) => Number(String(x).match(/\d{4}/)?.[0] ?? 0)))));
const title = `Cambridge Grade Thresholds ${NEWEST_YEAR}: O Level, IGCSE, A Level`;
const description =
  "Official Cambridge grade thresholds for O Level, IGCSE and A Level Accounting, Business and Economics, March 2024 to June 2026, with 2027 targets.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/grade-thresholds" },
  openGraph: { title, description, url: "/grade-thresholds", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

/** "7 January 2027" as 2027-01-07. */
const isoDay = (words: string) => new Date(`${words} UTC`).toISOString().slice(0, 10);

/**
 * The next series, until every syllabus has its tables. AS and A Level results
 * come out a week before O Level and IGCSE, so in between only the levels still
 * waiting are named, with the newest series they do have. `day` is resultsDayNow:
 * once a results day has come, the answer says the results are out.
 */
function nextSeriesFaq(day: string) {
  const next = NEXT_SESSION;
  if (!next) return [];
  const waiting = THRESHOLDS.filter((t) => !t.sessions[next.name]);
  if (!waiting.length) return [];
  const has = (q: (typeof waiting)[number]["qualification"]) => waiting.some((t) => t.qualification === q);
  const groups = [
    ...(has("A Level") ? [{ name: "AS and A Level", on: next.resultsDay["A Level"] }] : []),
    ...(has("IGCSE") || has("O Level") ? [{ name: "O Level and IGCSE", on: next.resultsDay.IGCSE }] : []),
  ].map((g) => ({ ...g, words: `${g.name} results on ${g.on}`, out: isoDay(g.on) <= day }));
  const said = (verb: string, xs: typeof groups) => (xs.length ? `Cambridge ${verb} ${next.name} ${xs.map((g) => g.words).join(", and ")}. ` : "");
  const newest = sessionsOf(waiting[0])[0];
  return [
    {
      q: `When are the ${next.name} grade thresholds out?`,
      a: `${said("released", groups.filter((g) => g.out))}${said("releases", groups.filter((g) => !g.out))}Cambridge publishes grade thresholds after each exam series, and I add them to each syllabus page after that. Until then, ${newest} is the latest series on those pages.`,
    },
  ];
}

/** Made again every hour, so on results day the answer changes by itself. */
export const revalidate = 3600;

const faqOn = (day: string) => [
  {
    q: "What is a grade threshold?",
    a: "The lowest total mark that earned each grade in one exam session. Cambridge sets them after the papers are marked, so they change every session and every variant.",
  },
  {
    q: "Is an A always 80%?",
    a: "No. In June 2026 the minimum for an A in IGCSE Accounting 0452 ranged from 80 to 88 out of 143 depending on the variant, which is 56% to 62%. Each syllabus page shows the real numbers.",
  },
  {
    q: "Which variant did I sit?",
    a: "The second digit of your paper code. Paper 12 or 22 means variant 2. Schools in the same region usually sit the same variant.",
  },
  ...nextSeriesFaq(day),
  {
    q: "Where do these numbers come from?",
    a: "Cambridge International's own grade threshold tables. Every session on every page links to the official PDF.",
  },
];

/** The newest series every syllabus here has: on results day the A Level tables arrive a week before the rest. */
const newestForAll = SESSIONS.find((x) => THRESHOLDS.every((t) => t.sessions[x])) ?? SESSIONS[0];

export default function GradeThresholdsHub() {
  const score = estimateScore();
  const FAQ = faqOn(resultsDayNow(new Date()));
  const groups = ["O Level", "IGCSE", "AS and A Level"].map((level) => ({ level, pages: THRESHOLD_PAGES.filter((p) => p.level === level) }));
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Grade thresholds", path: "/grade-thresholds" }])} />
      <JsonLd data={faqLd(FAQ)} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Grade thresholds" }]} />
        <h1 className="mt-8 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">
          Cambridge grade thresholds for Accounting, Business and Economics
        </h1>
        {score && (
          <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">
            {score.of
              ? `${score.name}: my estimate held the real A mark on ${score.inside} of ${score.of} papers. Each page shows its own score.`
              : `Each page also has my estimate for ${score.name}, paper by paper.`}
          </p>
        )}

        {groups.map((gr) => (
          <Section key={gr.level} title={gr.level}>
            <ul className="pc-surface grid divide-y divide-hairline overflow-hidden rounded-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {gr.pages.map((p) => {
                const s = p.syllabuses[p.syllabuses.length - 1];
                const latest = sessionsOf(s)[0];
                const top = gradesOf(s)[0];
                const sp = spread(s, latest, top);
                return (
                  <li key={p.slug}>
                    <Link
                      prefetch={false}
                      href={`/grade-thresholds/${p.slug}`}
                      className="row-link group flex h-full min-h-16 items-center gap-4 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold sm:items-start sm:py-5"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base font-semibold text-foreground">
                        {p.subject} <span className="tabular-nums">{p.code}</span>
                        {p.code === "0450" ? " (now 0264)" : p.code === "7115" ? " (now 7081)" : ""}
                      </span>
                      {sp && (
                        <span className="mt-1 text-sm tabular-nums text-muted-foreground">
                          {gradeShown(s.qualification, top)} in {latest}: {pct(sp.low.min, sp.low.max)}%
                          {sp.low.min !== sp.high.min ? ` to ${pct(sp.high.min, sp.high.max)}%` : ""}
                        </span>
                      )}
                      </span>
                      <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m8 5 5 5-5 5" />
                      </svg>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        ))}

        <Section
          title="Have your marks already?"
          intro={<p>For a real exam, open your subject above and pick your variant. For a mock, use the grade predictor.</p>}
        >
          <Link prefetch={false} href="/tools/grade-predictor" className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Try the free grade predictor
          </Link>
        </Section>

        <Section title="Questions students ask">
          <FaqList items={FAQ} />
        </Section>

        <section aria-labelledby="about-gt" className="mt-12 border-t border-hairline pt-6">
          <h2 id="about-gt" className="text-sm font-semibold text-muted-foreground">About these thresholds</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">
            The minimum marks for every grade and paper variant, straight from Cambridge&apos;s published tables, for every series from{" "}
            {SESSIONS[SESSIONS.length - 1]} to {newestForAll}. O Level has June and November tables only. Each page also shows a target for each grade:
            the highest minimum in the series listed there. There is a calculator for your own marks too.
          </p>
        </section>

        <RelatedLinks
          chevron
          links={[
            { href: "/blog/a-level-a-star-marks-9706-9708-9609", label: "Marks for an A* and how grade thresholds work" },
            { href: "/past-papers", label: "Past papers with mark schemes" },
            { href: "/syllabus", label: "Cambridge syllabus checklists" },
            RESULTS_LINK,
            ...PRIVATE_LINKS,
          ]}
        />
      </div>
    </MarketingShell>
  );
}
