import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { TrackedLink } from "@/components/landing/TrackedLink";
import { ResultsCheck, type ResultsCheckProps } from "@/components/study/ResultsCheck";
import { Crumbs } from "@/components/study/StudyBits";
import { EXAM_PAPERS } from "@/lib/exam-dates";
import { LANDING, waTextLink } from "@/lib/landing";
import { FINDINGS } from "@/lib/findings";
import { articleLd, breadcrumbLd, fitTitle } from "@/lib/seo";
import { estimateFor } from "@/lib/threshold-estimates";
import { THRESHOLD_PAGES, cambridgeList } from "@/lib/threshold-pages";
import { DATES, MESSAGE, PLAN, REMARK_DAYS, SOURCES, dayInPakistan, dayWords, planFrom, resultsDayNow, todayOn } from "./rules";
import "./results-day.css";

/**
 * For a student or parent looking at a grade they did not expect. The facts and
 * dates are in rules.ts, read from Cambridge's own documents. The page is made
 * again every 15 minutes at most, so a date that has passed is never offered as
 * a choice, and results day turns over soon after 11 in the morning in Pakistan.
 */
export const revalidate = 900;

const path = "/results-day";
const title = "Cambridge Results January 2027: Remark or Resit?";
const description =
  "Not the grade you expected? What to check today, and three choices with Cambridge's real dates: ask for a remark, sit again in May and June 2027, or move on.";
const PUBLISHED = "2026-12-25";
const UPDATED = "2026-12-29";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "article", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const goldButton =
  "inline-flex min-h-13 w-full items-center justify-center rounded-full bg-gold px-8 text-lg font-semibold text-on-brand transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto";
const textLink =
  "font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const quietLink = "underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-foreground";

function To({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} className={textLink}>
      {children}
    </Link>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id.replace(/-h$/, "")} aria-labelledby={id} className="mt-16 scroll-mt-28 md:mt-24">
      <h2 id={id} className="text-balance text-[1.75rem] font-bold leading-[1.12] md:text-4xl">
        {title}
      </h2>
      <div className="mt-5 text-lg leading-relaxed text-muted-foreground md:mt-6">{children}</div>
    </section>
  );
}

/** One of the three choices: its name, who it suits, then the facts. */
function Choice({ id, name, suits, children }: { id: string; name: string; suits: string; children: ReactNode }) {
  return (
    <div id={id} className="mt-10 scroll-mt-28 first:mt-0">
      <h3 className="text-xl font-bold text-ink md:text-2xl">{name}</h3>
      <p className="mt-2 text-body">{suits}</p>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

/** Each subject's code at each level, from the threshold pages themselves. */
const CHECK_SUBJECTS: ResultsCheckProps["subjects"] = (["Accounting", "Business", "Economics"] as const).map((name) => ({
  name,
  codes: Object.fromEntries(
    THRESHOLD_PAGES.filter((p) => p.subject === name).flatMap((p) => p.syllabuses.map((s) => [s.qualification, p.code])),
  ) as ResultsCheckProps["subjects"][number]["codes"],
}));

/** Where my estimate for this series sits, by syllabus code. Null when the newest estimate is for another series. */
const ESTIMATES = (() => {
  const held = THRESHOLD_PAGES.filter((p) => estimateFor(p.code)?.name === DATES.series);
  return held.length ? Object.fromEntries(held.map((p) => [p.code, `/grade-thresholds/${p.slug}#estimate`])) : null;
})();

/** "4 May": the first paper of a level in Pakistan, from the timetable the site already uses. */
const firstPaper = (level: "AS" | "A2" | "O") => dayWords(EXAM_PAPERS.filter((p) => p.level === level).map((p) => p.date).sort()[0]);

const phoneShown = `+${LANDING.waNumber.slice(0, 2)} ${LANDING.waNumber.slice(2, 5)} ${LANDING.waNumber.slice(5)}`;

export default function ResultsDayPage() {
  const clock = new Date();
  const day = dayInPakistan(clock);
  const now = todayOn(day, resultsDayNow(clock));
  // Before the first results the page is about dates. From then on it opens on today.
  const out = now.waiting !== "both";
  const plan = planFrom(day);
  const canSit = now.entries !== "closed";

  const datesPart = (
    <Part id="dates-h" title={out ? "When are the next results?" : "When do results come out?"}>
      <p>
        A Level results come earlier from 2027. For the May and June 2027 exams, AS and A Level results are out on{" "}
        <strong className="text-ink">{dayWords(DATES.nextResultsALevel, { weekday: true, year: true })}</strong>. Cambridge says that is almost
        two weeks earlier than before.
      </p>
      <dl className="mt-6 space-y-6">
        <div>
          <dt className="font-semibold text-ink">May and June 2027 exams</dt>
          <dd className="mt-1">AS and A Level: {dayWords(DATES.nextResultsALevel, { year: true })}</dd>
          <dd>O Level and IGCSE: {dayWords(DATES.nextResultsOLevel, { year: true })}</dd>
        </div>
        <div>
          <dt className="font-semibold text-ink">October and November 2026 exams</dt>
          <dd className="mt-1">AS and A Level: {dayWords(DATES.resultsALevel, { year: true })}</dd>
          <dd>O Level and IGCSE: {dayWords(DATES.resultsOLevel, { year: true })}</dd>
        </div>
      </dl>
      <p className="mt-6">
        Your school or exam centre gives you your results, so ask how it shares them. Cambridge gives teachers the grade thresholds on the same
        day.
      </p>
    </Part>
  );

  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Results day", path }])} />
      <JsonLd data={articleLd({ headline: title, description, path, datePublished: PUBLISHED, dateModified: UPDATED })} />

      <article className="results-day public-calm mx-auto max-w-2xl px-5 pb-20 pt-8 md:pb-28 md:pt-14">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Results day" }]} />

        <h1 className="mt-7 text-balance text-[2.5rem] font-extrabold leading-[1.04] md:mt-10 md:text-6xl">Not the grade you expected?</h1>
        <p className="mt-5 text-pretty text-lg leading-relaxed text-body md:text-xl md:leading-relaxed">
          You don&apos;t have to decide anything today. Here is what to check first, and the three choices you have after that.
        </p>
        {now.waiting !== "none" && (
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            {now.waiting === "both" ? <>AS and A Level results come out on {dayWords(DATES.resultsALevel, { weekday: true, year: true })}. </> : "AS and A Level results are out. "}
            O Level and IGCSE results come out on {dayWords(DATES.resultsOLevel, { weekday: true, year: true })}.{" "}
            {now.waiting === "both" ? "Both are" : "That is"} at 11 in the morning in Pakistan.
          </p>
        )}
        {now.allOut && <p className="mt-4 text-base leading-relaxed text-muted-foreground">All the {DATES.series} results are out.</p>}

        {!out && datesPart}
        <Part id="today-h" title="What to do today">
          <ol className="list-decimal space-y-5 pl-6 marker:font-semibold marker:text-faint">
            <li className="pl-1">
              <span className="font-semibold text-ink">Read the statement slowly.</span> Is it an AS or a full A Level? PENDING means the result is still coming. NO RESULT usually means a paper is missing, so ask your school or centre today.
            </li>
            <li className="pl-1">
              <span className="font-semibold text-ink">Ask them for your marks on each paper, and the weighted total.</span> In some subjects the papers don&apos;t count equally, so don&apos;t just add them up. The percentage uniform mark on some statements isn&apos;t your marks.
            </li>
            <li className="pl-1">
              <span className="font-semibold text-ink">Count how far you were from the next grade.</span>{" "}
              {out ? (
                <>
                  You can do it <a href="#close" className={textLink}>below</a> in a minute.
                </>
              ) : (
                <>
                  Use the <To href="/grade-thresholds">grade thresholds</To> for {DATES.series}. If that table isn&apos;t out yet, wait for it, because the numbers change every session.
                  {ESTIMATES && " Until then, each of those pages has my estimate."}
                </>
              )}
            </li>
          </ol>
          {out && (
            <p className="mt-6">
              Got the grade you wanted? Well done. If it was AS, your next papers are <To href="/past-papers/topics">here, by topic</To>.
            </p>
          )}
        </Part>

        {out && (
          <Part id="close-h" title="How close were you?">
            <ResultsCheck
              series={DATES.series}
              subjects={CHECK_SUBJECTS}
              levels={(["O Level", "IGCSE", "AS Level", "A Level"] as const).map((q) => ({
                q,
                list: cambridgeList(q),
                comes: now.waiting === "o-level" && (q === "O Level" || q === "IGCSE") ? dayWords(DATES.resultsOLevel, { weekday: true, year: true }) : null,
              }))}
              remarkOpen={now.remarkOpen}
              estimates={ESTIMATES ?? {}}
            />
          </Part>
        )}

        <Part id="choices-h" title="Your three choices">
          <Choice id="remark" name="Ask for a remark" suits="It suits you if you were a few marks away on a written paper, and you know that a small gap may not close.">
            <p>
              An examiner checks that the mark scheme was applied properly. Your mark can go up, go down or stay the same. Your grade can&apos;t go down: Cambridge keeps it the same or raises it. But if you carry your AS marks forward to A Level, a lower mark goes with you. Multiple choice papers can&apos;t be reviewed this way.
            </p>
            {now.remarkOpen ? (
              <>
                <p>First ask if your school can download your marked paper from Cambridge. Seeing it helps you decide.</p>
                <p>
                  Your school or centre sends the request. Cambridge&apos;s last day is <strong className="whitespace-nowrap text-ink">{dayWords(DATES.remark)}</strong>. Schools
                  and the British Council can close sooner, so ask for their date. The answer normally takes up to {REMARK_DAYS} days. If you might also sit again, don&apos;t wait for it. Your school&apos;s entry date can come first.
                </p>
              </>
            ) : (
              <p>The last day to ask about a November 2026 result was {dayWords(DATES.remark, { year: true })}, so this one has closed.</p>
            )}
            <p>
              <To href="/blog/cambridge-remark-review-of-marking-is-it-worth-it">Is a remark worth it?</To>
            </p>
          </Choice>

          <Choice
            id="again"
            name={canSit ? "Sit again in May and June 2027" : "Sit again later in 2027"}
            suits="It suits you if the grade matters for what comes next, and you can give the subject steady time every week."
          >
            {now.entries === "open" && (
              <p>
                Cambridge&apos;s last day for entries is <strong className="whitespace-nowrap text-ink">{dayWords(DATES.entries)}</strong>. Schools and centres need it sooner, so ask yours for its own date this week.
              </p>
            )}
            {now.entries === "late" && (
              <p>
                The normal entry date has passed. Cambridge takes late entries until <strong className="whitespace-nowrap text-ink">{dayWords(DATES.lateEntries)}</strong>,
                but schools and centres need them sooner, so ask today.
              </p>
            )}
            {now.entries === "closed" && (
              <p>Entries for May and June 2027 have closed. The next exams are in October and November, so ask your school or centre for its entry date.</p>
            )}
            {canSit && (
              <p>
                No school? In Pakistan you enter through the British Council.{" "}
                {now.privateEntries === "open" && (
                  <>
                    Its last normal day is <strong className="whitespace-nowrap text-ink">{dayWords(DATES.privatePakistan)}</strong>, and you have to pay by then too.
                  </>
                )}
                {now.privateEntries === "late" && (
                  <>
                    Its normal day has passed. Late entry is open until <strong className="whitespace-nowrap text-ink">{dayWords(DATES.privatePakistanLate)}</strong> and
                    costs more.
                  </>
                )}
                {now.privateEntries === "closed" && <>Its dates have passed, so ask them today what is still possible.</>} Read{" "}
                <To href="/private-candidates/pakistan">how private entry works</To>.
              </p>
            )}
            <p>
              In O Level and IGCSE Accounting, Business and Economics you sit both papers again. The syllabus is new for 2027, so check{" "}
              <To href="/past-papers/2027-changes">what changed</To> before you open your old notes.
            </p>
            <p>
              Is November easier? Not by enough to matter. <To href="/questions/may-june-vs-october-november">I checked {FINDINGS.juneNovember.total.pairs} pairs</To>.
            </p>
          </Choice>

          <Choice id="move-on" name="Move on" suits="It suits you if this grade already gets you where you're going, or your other subjects need the time more.">
            <p>First ask the school or university which grade they really need. You can still take the subject again in a later session.</p>
          </Choice>
        </Part>

        <Part id="as-h" title="If it was AS or A Level">
          <ul className="list-disc space-y-4 pl-6 marker:text-faint">
            <li className="pl-1">
              <span className="font-semibold text-ink">Happy enough with your AS?</span> Keep it and sit only the A2 papers, for the first time or again. Cambridge calls this
              carrying forward.
            </li>
            <li className="pl-1">
              <span className="font-semibold text-ink">Did AS pull you down?</span> You can sit AS and A2 together and bring the old AS marks along too. Cambridge then counts whichever is better. That&apos;s four papers in one subject.
            </li>
            <li className="pl-1">
              <span className="font-semibold text-ink">Check the age of your AS.</span> It lasts 13 months. An AS from June 2026 can be used up to June
              2027, and one from November 2026 up to November 2027. If yours is older, you sit all four papers.
            </li>
            <li className="pl-1">
              <span className="font-semibold text-ink">Sat all four papers this time, but did better in AS before?</span> Tell your school now. Cambridge can still change
              your entry after A Level results, so that better AS marks from June 2026 or November 2025 count. It depends on the subject, and Cambridge charges for a late change.
            </li>
          </ul>
          <p className="mt-5">
            You can&apos;t carry one AS paper on its own. Check the entry with your school or centre before it goes in.
          </p>
        </Part>

        {canSit && (
          <Part id="plan-h" title={plan.length === PLAN.length ? "If you sit again, a plan from January" : "If you sit again, a plan from here"}>
            <dl className="space-y-6">
              {plan.map((m) => (
                <div key={m.name}>
                  <dt className="font-semibold text-ink">{m.name}</dt>
                  <dd className="mt-1">{m.text}</dd>
                </div>
              ))}
              <div>
                <dt className="font-semibold text-ink">May and June</dt>
                <dd className="mt-1">
                  In my three subjects, the first papers in Pakistan are on {firstPaper("AS")} for AS, {firstPaper("O")} for O Level and IGCSE, and{" "}
                  {firstPaper("A2")} for A2. Find yours in the <To href="/tools/exam-timetable">exam dates</To>.
                </dd>
              </div>
            </dl>

            <h3 className="mt-12 text-xl font-bold text-ink md:text-2xl">What to practise most</h3>
            <dl className="mt-5 space-y-5">
              <div>
                <dt className="font-semibold text-ink">Accounting</dt>
                <dd className="mt-1">Whole questions, with every working shown and every label written in full.</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Business</dt>
                <dd className="mt-1">Answers that use the business in the question, and end with a decision and a reason.</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Economics</dt>
                <dd className="mt-1">Explaining each step from cause to effect, with a clear diagram where it helps.</dd>
              </div>
            </dl>
            <p className="mt-6">
              It&apos;s all here, free: <To href="/past-papers/topics">questions by topic</To> and <To href="/past-papers">full past papers</To> with mark
              schemes.
            </p>
          </Part>
        )}

        <Part id="send-h" title="Not sure which one is you?">
          <p>
            Send me the grade, and your marks on each paper if you have them. You&apos;ll get an honest answer, also when the answer is not to sit
            again. Parents can write to me too.
          </p>
          <div data-hero-cta className="mt-7">
            <TrackedLink href={waTextLink(MESSAGE)} props={{ from: "results-day" }} className={goldButton}>
              Send me your result
            </TrackedLink>
          </div>
          <p className="mt-4 text-base leading-relaxed">
            This opens WhatsApp with a short message to fill in. Nothing is sent until you press send. If it doesn&apos;t open, my number is{" "}
            <span className="whitespace-nowrap font-semibold text-ink">{phoneShown}</span>.
          </p>
        </Part>

        {out && datesPart}

        <p className="mt-16 text-sm leading-relaxed text-faint md:mt-24">
          Dates and rules checked on {dayWords(PUBLISHED, { year: true })} in Cambridge&apos;s and the British Council&apos;s own pages:{" "}
          {SOURCES.map((s, i) => (
            <span key={s.href}>
              {i > 0 && (i === SOURCES.length - 1 ? " and " : ", ")}
              <a href={s.href} className={quietLink} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            </span>
          ))}
          .
        </p>
      </article>
    </MarketingShell>
  );
}
