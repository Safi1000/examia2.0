import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { Bars, MarkKey } from "@/components/findings/Bars";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { Crumbs, Section } from "@/components/study/StudyBits";
import { FINDINGS, FINDINGS_PUBLISHED, FINDINGS_UPDATED, PREDICTED_PATH, count, lastYear, whole } from "@/lib/findings";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { articleLd, breadcrumbLd, fitTitle } from "@/lib/seo";

/**
 * Tests the idea behind predicted papers ("this topic is due") on the past
 * papers on this site. Every number is read from lib/findings.json; run
 * scripts/build-findings.mjs after new papers are added. That script stops with
 * a message if the results stop saying what these sentences say.
 */
const [LONG, RECENT] = FINDINGS.due;
const [last1, , last3] = LONG.tests;
const [, recent2, recent3] = RECENT.tests;

const title = `Are Predicted Papers Accurate? ${LONG.papers} Cambridge Papers Tested`;
const description = `Mostly no. I checked ${LONG.papers} Cambridge papers from ${LONG.since} to ${lastYear}. A topic missing from the last paper was no more likely to come up next. See the numbers.`;

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: PREDICTED_PATH },
  openGraph: { title, description, url: PREDICTED_PATH, type: "article", images: ["/opengraph-image"] },
};

const link = "text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const prose = "max-w-[62ch] space-y-5 text-lg leading-relaxed text-body";

const in100 = (n: number) => `${whole(n)} in 100`;
/** A full bar stands for 60 in 100 in both pictures, so they can be compared by eye. */
const FULL = 60;

const missing = (t: (typeof LONG.tests)[number], label: string) => ({
  key: `none-${t.last}`,
  label,
  value: t.inNone.pct,
  shown: in100(t.inNone.pct),
  detail: `${count(t.inNone.hit)} of ${count(t.inNone.of)}`,
  mark: t.chance,
  markWords: `A random order gives ${in100(t.chance)}`,
});

const paperOf = (code: string) => PAST_PAPER_SYLLABI.find((s) => s.code === code)!;
const best = FINDINGS.topFive[0];
const low = FINDINGS.topFive.filter((r) => r.pct < 30);
const written = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(FINDINGS_UPDATED));

export default function PredictedPapersPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Past papers", path: "/past-papers" }, { name: "Are predicted papers right?", path: PREDICTED_PATH }])} />
      <JsonLd data={articleLd({ path: PREDICTED_PATH, headline: "Are predicted papers right?", description, datePublished: FINDINGS_PUBLISHED, dateModified: FINDINGS_UPDATED })} />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop />
        <div>
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: "Predicted papers" }]} />
        </div>
        <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">Are predicted papers right?</h1>
        <p className="mt-5 max-w-[60ch] text-xl leading-relaxed text-body">
          Mostly no. The idea is that a topic is due because it has not come up lately. I checked that on {LONG.papers} Cambridge papers from {LONG.since} to {lastYear}. A topic missing from the last paper was no more likely to come up than if the papers
          had been in a random order.
        </p>
        <p className="mt-4 text-sm text-faint">
          By{" "}
          <Link prefetch={false} href="/about" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground">
            Hamza Sadakat
          </Link>
          , {written}
        </p>

        <Section title="What happened in the next paper">
          <p className="max-w-[62ch] text-lg leading-relaxed text-body">I took every topic in every paper and looked at the next paper. Did the topic come up?</p>
          <div className="mt-8">
            <Bars
              max={FULL}
              label="How often a topic came up in the next paper"
              bars={[
                {
                  key: "all-1",
                  label: "It was in the last paper",
                  value: last1.inAll.pct,
                  shown: in100(last1.inAll.pct),
                  detail: `${count(last1.inAll.hit)} of ${count(last1.inAll.of)}`,
                  mark: last1.inAll.chance,
                  markWords: `A random order gives ${in100(last1.inAll.chance)}`,
                },
                missing(last1, "Missing from the last paper"),
                missing(last3, "Missing from the last three"),
              ]}
            />
            <MarkKey>The gold line is the same papers shuffled into a random order, {count(FINDINGS.shuffles)} times.</MarkKey>
          </div>
          <div className={`mt-8 ${prose}`}>
            <p>Look at where the gold lines sit. They are almost exactly at the end of each bar. So across all {FINDINGS.due[0].papers} papers, the order told me almost nothing about the next one.</p>
            <p>Topics from the last paper do come back more often. That is only because some topics are common. They would come back just as often in a random order.</p>
          </div>
        </Section>

        <Section title="Where it leans the other way">
          <p className="max-w-[62ch] text-lg leading-relaxed text-body">
            I ran the same check on papers since {RECENT.since} only. That is {RECENT.papers} papers. This time a missing topic did a little better than a random order.
          </p>
          <div className="mt-8">
            <Bars
              max={FULL}
              label={`How often a missing topic came up, papers since ${RECENT.since}`}
              bars={[missing(RECENT.tests[0], "Missing from the last paper"), missing(recent2, "Missing from the last two"), missing(recent3, "Missing from the last three")]}
            />
            <MarkKey>The gold line is a random order again.</MarkKey>
          </div>
          <div className={`mt-8 ${prose}`}>
            <p>
              A topic missing three times in a row came up {in100(recent3.inNone.pct)}. A random order gives about {whole(recent3.chance)}, and luck alone rarely goes past {whole(recent3.high)}. So there may be a small pull towards a topic that has been
              away. The A Level papers changed in {RECENT.since}, so the older ones could be hiding it.
            </p>
            <p>
              I would not plan around it. That topic still stayed away {whole(100 - recent3.inNone.pct)} times in 100. A topic that had come up three times in a row came back {whole(recent3.inAll.pct)} times in 100.
            </p>
          </div>
        </Section>

        <Section title="What works better">
          <div className={prose}>
            <p>Start with the topics that come up most. How far that gets you depends on the paper.</p>
            <p>For each paper I ranked the topics using older papers only. Then I counted how many of the later questions the top five covered.</p>
          </div>
          <table className="mt-8 w-full border-collapse text-left text-base tabular-nums">
            <caption className="sr-only">How many later questions the top five topics covered, by paper</caption>
            <thead>
              <tr className="align-bottom text-sm text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold">Paper</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold sm:px-3">Topics seen</th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">Top five covered</th>
              </tr>
            </thead>
            <tbody>
              {FINDINGS.topFive.map((r) => {
                const s = paperOf(r.code);
                return (
                  <tr key={`${r.code}-${r.paper}`} className="border-t border-hairline">
                    <th scope="row" className="py-1 pr-3 font-semibold">
                      <Link prefetch={false} href={`/past-papers/${s.slug}/most-repeated-topics`} className="group flex min-h-12 flex-col justify-center rounded-sm py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                        <span className="whitespace-nowrap text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 group-hover:decoration-gold">
                          {r.code} Paper {r.paper}
                        </span>
                        <span className="mt-0.5 text-sm font-normal text-faint">
                          {s.level === "IGCSE" ? "IGCSE" : "A Level"} {s.subject}
                        </span>
                      </Link>
                    </th>
                    <td className="px-2 py-1 text-right text-body sm:px-3">{r.topics}</td>
                    <td className="py-1 pl-3 text-right font-semibold text-foreground">{in100(r.pct)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={`mt-8 ${prose}`}>
            <p>
              In A Level Accounting, five topics cover most of the written paper, because only {best.topics} come up at all. In {low.map((r) => `${r.code} Paper ${r.paper}`).join(" and ")}, about {whole(100 - low[0].pct)} questions in 100 were on something
              else. Learn the common topics first, then keep going.
            </p>
            <p>Each paper above links to its full list of topics, with the most common at the top.</p>
          </div>
        </Section>

        <Section title="Is a predicted paper useless, then?">
          <div className={prose}>
            <p>
              No. It is extra practice. Use it to test yourself, not to choose what to skip. My{" "}
              <Link prefetch={false} href="/past-papers/2027-mocks" className="text-foreground underline decoration-hairline-strong underline-offset-4 hover:decoration-foreground">
                2027 Paper 1 mocks
              </Link>{" "}
              are the same: practice, not a forecast.
            </p>
            <p>
              Do the real ones first. They come with the real mark scheme and the real grade marks. All of them are on the{" "}
              <Link prefetch={false} href="/past-papers" className={link}>
                past papers page
              </Link>
              .
            </p>
          </div>
        </Section>

        <Section title="How I counted" id="how">
          <ul className="max-w-[62ch] list-disc space-y-3 pl-5 text-base leading-relaxed text-body marker:text-faint">
            <li>I tested the idea that a topic is due. I did not test any one seller&apos;s paper, and I cannot see how each one is made.</li>
            <li>I used ten written papers, all variant 2, at every sitting since {LONG.since}: {FINDINGS.papersTested.join(", ")}.</li>
            <li>
              The O Level papers are left out, because {PAST_PAPER_SYLLABI.filter((s) => s.level === "O Level").map((s) => s.code).join(", ").replace(/, (\d+)$/, " and $1")} share their papers with IGCSE.
            </li>
            <li>
              A topic is one line of the current syllabus, such as 1.2. A question can have a main topic and a second one, and both count. The sorting is my own judgement. You can check it on the{" "}
              <Link prefetch={false} href="/past-papers/topics" className={link}>
                topic pages
              </Link>
              .
            </li>
            <li>I counted whether a topic came up, not how many marks it was worth.</li>
            <li>
              I ran six checks: missing from the last one, two and three papers, since {LONG.since} and since {RECENT.since}. Four matched a random order. Two were a little above it, missing twice ({in100(recent2.inNone.pct)}, random {whole(recent2.chance)})
              and missing three times, both since {RECENT.since}.
            </li>
            <li>The top five table counts main topics only, in every variant, and skips papers with fewer than 100 later questions.</li>
          </ul>
          <p className="web-only mt-6">
            <a
              href="/data/predicted-papers-test.csv"
              download
              className="inline-flex min-h-12 items-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-foreground transition-colors duration-150 hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              Download the numbers as a spreadsheet
            </a>
          </p>
          <p className="mt-6 max-w-[62ch] text-base leading-relaxed text-muted-foreground">
            Teachers are welcome to use these numbers. Please link to this page. If you find a mistake,{" "}
            <Link prefetch={false} href="/corrections" className={link}>
              tell me
            </Link>
            .
          </p>
        </Section>

        <RelatedLinks
          chevron
          links={[
            { href: "/past-papers/topics", label: "Past paper questions by topic" },
            { href: "/past-papers/examiner-reports", label: "Examiner reports: the mistakes that cost marks" },
            { href: "/questions/may-june-vs-october-november", label: "Is October/November harder than May/June?" },
            { href: "/past-papers/2027-changes", label: "What changes in the 2027 exams" },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
