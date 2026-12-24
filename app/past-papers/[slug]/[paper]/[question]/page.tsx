import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { TrialBox } from "@/components/study/StudyBits";
import { Crop } from "@/components/past-papers/TopicalList";
import { Blocks } from "@/components/papers/WorkedSolution";
import { ShowAllAnswers } from "@/components/papers/ShowAllAnswers";
import { AnswerLayout, QuestionBlocks } from "@/components/papers/QuestionText";
import { SelfMark, SelfMarkTotal } from "@/components/papers/SelfMark";
import { PAPERS_UPDATED, cieCode, paperHref, paperTitle, seriesHref, sessionLabel } from "@/lib/past-papers";
import { absolute, breadcrumbLd } from "@/lib/seo";
import {
  QUESTION_PAGES,
  moreOnTopic,
  questionDescription,
  questionHref,
  questionPage,
  questionPagesFor,
  questionSlug,
  questionTitle,
  type SolutionBlock,
} from "@/lib/question-pages";

export const dynamicParams = false;
export function generateStaticParams() {
  return QUESTION_PAGES.map((q) => ({ slug: q.s.slug, paper: q.p.slug, question: questionSlug(q.n) }));
}

type Props = { params: Promise<{ slug: string; paper: string; question: string }> };

async function load(params: Props["params"]) {
  const { slug, paper, question } = await params;
  return questionPage(slug, paper, question);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = await load(params);
  if (!q) return {};
  const title = questionTitle(q);
  const description = questionDescription(q);
  const url = questionHref(q);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article", images: ["/opengraph-image"] },
  };
}

const plural = (n: number) => `${n} mark${n === 1 ? "" : "s"}`;
const lead = (b: SolutionBlock) => (b.k === "p" ? (b.t[0]?.t ?? "").trim() : "");
/** The worked solution's own labelled lines, shown outside the fold. */
const isAsk = (b: SolutionBlock) => /^What it is really asking/i.test(lead(b));
const isWhere = (b: SolutionBlock) => /^Where (marks go|students lost marks)/i.test(lead(b));
/** "Where marks go:" → "Where the marks go" as a small heading, the rest as the paragraph. */
function whereParts(b: SolutionBlock) {
  if (b.k !== "p") return null;
  const first = b.t[0].t.replace(/[:.]\s*$/, "").trim();
  const heading = /^Where marks go/i.test(first) ? "Where the marks go" : "Where students lost marks";
  const rest = b.t.slice(1).map((x, k) => (k === 0 ? { ...x, t: x.t.trim().charAt(0).toUpperCase() + x.t.trim().slice(1) } : x));
  return { heading, blocks: [{ k: "p" as const, t: rest.length ? rest : [{ t: b.t[0].t.replace(/^Where[^:]*:\s*/i, "") }] }] };
}

const quiet =
  "inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground";

export default async function QuestionPage({ params }: Props) {
  const q = await load(params);
  if (!q) notFound();
  const { s, p, n } = q;
  const code = cieCode(p);
  const url = questionHref(q);
  const paperUrl = paperHref(s.slug, p);
  const siblings = questionPagesFor(p);
  const i = siblings.indexOf(q);
  const prev = i > 0 ? siblings[i - 1] : null;
  const next = i < siblings.length - 1 ? siblings[i + 1] : null;
  const more = moreOnTopic(q);
  const fixes = (q.report?.notes ?? []).filter((x) => x.fix);
  const hasCrop = q.segs.length > 0;
  const text = q.text;
  const answersId = "answers";

  return (
    <MarketingShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "LearningResource",
          name: questionTitle(q),
          url: absolute(url),
          learningResourceType: "Worked solution",
          educationalLevel: s.level,
          about: q.topics[0]?.name ?? s.subject,
          inLanguage: "en",
          isAccessibleForFree: true,
          provider: { "@type": "Organization", name: "Hamza Teaches", url: absolute("/") },
          author: { "@type": "Organization", name: "Hamza Teaches", url: absolute("/") },
          dateModified: PAPERS_UPDATED,
          isPartOf: { "@type": "LearningResource", name: `${code} ${s.name} past paper`, url: absolute(paperUrl) },
        }}
      />
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Past papers", path: "/past-papers" },
          { name: s.name, path: `/past-papers/${s.slug}` },
          { name: sessionLabel(p.session), path: seriesHref(s.slug, p.session) },
          { name: code, path: paperUrl },
          { name: `Question ${n}`, path: url },
        ])}
      />
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-5 md:pt-10">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <Link prefetch={false} href="/past-papers" className="inline-flex min-h-11 items-center hover:text-foreground">
            Past papers
          </Link>
          <span aria-hidden className="inline-flex items-center">/</span>
          <Link prefetch={false} href={`/past-papers/${s.slug}`} className="inline-flex min-h-11 items-center hover:text-foreground">
            {s.short}
          </Link>
          <span aria-hidden className="inline-flex items-center">/</span>
          <Link prefetch={false} href={paperUrl} className="inline-flex min-h-11 items-center hover:text-foreground">
            {sessionLabel(p.session)} Paper {p.pv}
          </Link>
        </nav>

        <header className="mt-4">
          <h1 className="text-balance text-title font-extrabold leading-tight tracking-tight text-foreground md:text-4xl">
            Question {n}: {q.name}
          </h1>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-base text-muted-foreground">
            <span>
              <span className="font-semibold tabular-nums text-foreground">{p.code}/{p.pv}</span> {sessionLabel(p.session)}
            </span>
            <span>
              <span className="font-semibold tabular-nums text-foreground">{q.marks}</span> marks
            </span>
            <span>
              {q.parts.length} part{q.parts.length === 1 ? "" : "s"}
            </span>
            {q.minutes && (
              <span>
                about <span className="font-semibold tabular-nums text-foreground">{q.minutes}</span> minutes in the exam
              </span>
            )}
          </p>
          {q.topics.length > 0 && (
            <ul aria-label="Topics" className="mt-4 flex flex-wrap gap-2">
              {q.topics.map((t) => (
                <li key={t.num}>
                  <Link prefetch={false}
                    href={t.href}
                    className="inline-flex min-h-9 items-center rounded-full bg-gold-tint px-3.5 text-sm font-medium text-gold transition-colors duration-150 hover:bg-gold/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    {t.num} {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </header>

        {text && (
          <section aria-label="The question" className="mt-10 max-w-[68ch] text-[17px] leading-relaxed text-body">
            <QuestionBlocks blocks={text.stem} />
          </section>
        )}

        {!text && hasCrop && (
          <div className="mt-8 grid gap-1 overflow-hidden rounded-field">
            {q.segs.map((seg, k) => (
              <Crop key={k} seg={seg} night={false} alt={`Question ${n} from ${code}${q.segs.length > 1 ? `, part ${k + 1}` : ""}`} />
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ShowAllAnswers target={answersId} />
          {q.msPage && (
            <Link prefetch={false} href={`${paperUrl}?doc=ms&page=${q.msPage}`} className={quiet}>
              Open the mark scheme
            </Link>
          )}
          <Link prefetch={false} href={q.qpPage ? `${paperUrl}?page=${q.qpPage}` : paperUrl} className={quiet}>
            {text || hasCrop ? "See it on the original paper" : "Read the question on the paper"}
          </Link>
        </div>

        <section id={answersId} aria-labelledby="parts-h" className="mt-16">
          <h2 id="parts-h" className="text-2xl font-extrabold tracking-tight text-foreground">
            Part by part
          </h2>
          {q.parts.map((part) => {
            const ask = part.blocks.find(isAsk);
            const where = part.blocks.filter(isWhere).map(whereParts).filter((x) => !!x);
            const body = part.blocks.filter((b) => !isAsk(b) && !isWhere(b));
            const typed = text?.parts[part.label];
            const askText = ask?.k === "p" ? ask.t.slice(1).map((x, k) => (k === 0 ? { t: x.t.trim().charAt(0).toUpperCase() + x.t.trim().slice(1) } : x)) : null;
            return (
              <div key={part.label} className="mt-12">
                {typed && typed.before.length > 0 && (
                  <div className="mb-6 max-w-[68ch] text-[17px] leading-relaxed text-body">
                    <QuestionBlocks blocks={typed.before} />
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-6">
                  <h3 className="text-xl font-semibold leading-snug text-foreground">
                    <span className="mr-2 tabular-nums text-gold">{part.label}</span>
                    {typed ? <span className="sr-only">{part.title}</span> : part.title}
                  </h3>
                  <span className="flex-none text-sm tabular-nums text-muted-foreground">{plural(part.marks)}</span>
                </div>
                {typed && (
                  <p className="mt-2 max-w-[68ch] text-[17px] font-medium leading-relaxed text-foreground">
                    {typed.ask.map((x, k) => (x.b ? <strong key={k}>{x.t}</strong> : <span key={k}>{x.t}</span>))}
                  </p>
                )}
                {(typed?.layouts ?? (typed?.layout ? [typed.layout] : [])).map((l, k) => (
                  <AnswerLayout key={k} layout={l} />
                ))}
                {askText && (
                  <details className="group mt-4">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
                      <span aria-hidden className="grid size-6 place-items-center rounded-full bg-white/[0.06] text-muted-foreground transition-transform duration-300 group-open:rotate-45">
                        +
                      </span>
                      Stuck? A hint first
                    </summary>
                    <div className="pb-2 text-base leading-relaxed text-body sm:pl-9 [&>p:first-child]:mt-0">
                      <Blocks blocks={[{ k: "p", t: askText }] as never} />
                    </div>
                  </details>
                )}
                <details className="group mt-1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className="grid size-6 place-items-center rounded-full bg-gold-tint text-gold transition-transform duration-300 group-open:rotate-45">
                      +
                    </span>
                    Worked answer
                  </summary>
                  <div className="pb-2 text-base leading-relaxed text-muted-foreground sm:pl-9">
                    <Blocks blocks={body as never} />
                  </div>
                </details>
                {where.length > 0 && (
                  <div className="mt-5 grid gap-5">
                    {where.map((w, k) => (
                      <div key={k}>
                        <h4 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                          <span aria-hidden className="size-1.5 rounded-full bg-gold" />
                          {w.heading}
                        </h4>
                        <div className="text-base leading-relaxed text-body [&>p:first-child]:mt-1">
                          <Blocks blocks={w.blocks as never} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <SelfMark id={q.id} part={part.label} max={part.marks} />
              </div>
            );
          })}
          <SelfMarkTotal id={q.id} parts={q.parts.map((x) => x.label)} total={q.marks} />
        </section>

        {fixes.length > 0 && q.report && (
          <section aria-labelledby="fix-h" className="mt-16 max-w-[70ch]">
            <h2 id="fix-h" className="text-2xl font-extrabold tracking-tight text-foreground">
              Fix these before your exam
            </h2>
            <ul className="mt-4 grid gap-3">
              {fixes.map((f) => (
                <li key={f.q} className="grid grid-cols-[22px_1fr] gap-2.5 text-base leading-relaxed text-body">
                  <span aria-hidden className="mt-2 h-1.5 w-3 -rotate-45 border-b-2 border-l-2 border-gold" />
                  <span>
                    <span className="font-semibold tabular-nums text-foreground">{f.q}</span> {f.fix}
                  </span>
                </li>
              ))}
            </ul>
            <Link prefetch={false} href={q.report.href} className={`mt-3 text-sm ${quiet}`}>
              From the {q.report.label}
            </Link>
          </section>
        )}

        {more.length > 0 && (
          <section aria-labelledby="more-h" className="mt-16">
            <h2 id="more-h" className="text-2xl font-extrabold tracking-tight text-foreground">
              More questions on {q.topics[0].name.toLowerCase()}
            </h2>
            <ul className="mt-3 grid">
              {more.map((m) => (
                <li key={m.id}>
                  <Link prefetch={false} href={questionHref(m)} className="flex min-h-12 items-center justify-between gap-4 text-foreground hover:underline hover:decoration-hairline-strong hover:underline-offset-4">
                    <span>
                      {sessionLabel(m.p.session)} Paper {m.p.pv}, Question {m.n}: {m.name}
                    </span>
                    <span className="flex-none text-sm tabular-nums text-muted-foreground">{m.marks} marks</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link prefetch={false} href={q.topics[0].href} className={quiet}>
                  Every past paper question on {q.topics[0].num} {q.topics[0].name}
                </Link>
              </li>
            </ul>
          </section>
        )}

        <nav aria-label="Other questions on this paper" className="mt-14 flex flex-wrap justify-between gap-4">
          <Link prefetch={false} href={prev ? questionHref(prev) : paperUrl} className="grid min-h-11 gap-0.5 text-foreground">
            <span className="text-sm text-muted-foreground">{prev ? "Previous question" : "Back to"}</span>
            {prev ? `Question ${prev.n}: ${prev.name}` : `The whole paper, ${paperTitle(p)}`}
          </Link>
          {next && (
            <Link prefetch={false} href={questionHref(next)} className="ml-auto grid min-h-11 gap-0.5 text-right text-foreground">
              <span className="text-sm text-muted-foreground">Next question</span>
              Question {next.n}: {next.name}
            </Link>
          )}
        </nav>

        <TrialBox
          from={`question:${code}#${n}`}
          subject={s.subject}
          level={s.trialLevel}
          title="Lost marks you can't explain?"
          body={`That's what I fix in class: the exact ${s.short} questions you keep dropping marks on, with the mark scheme open. Start with one free lesson.`}
        />

        <p className="mt-12 text-sm text-faint">Papers, mark schemes and reports are © Cambridge University Press &amp; Assessment, shared here for students&apos; revision.</p>
      </div>
    </MarketingShell>
  );
}
