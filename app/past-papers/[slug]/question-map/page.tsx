import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { QuestionMap } from "@/components/findings/QuestionMap";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { RelatedLinks, syllabusLinks } from "@/components/study/RelatedLinks";
import { Crumbs } from "@/components/study/StudyBits";
import { FINDINGS, PREDICTED_PATH } from "@/lib/findings";
import { codesLabel, pastPaperSyllabus } from "@/lib/past-papers";
import { mapInSearch, questionMap, questionMapDescription, questionMapHref, questionMapSyllabuses, questionMapTitle } from "@/lib/question-map";
import { searchRobots } from "@/lib/search-visible";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import { currentSyllabus, hasTopical } from "@/lib/topical";

/** Every past paper question by topic, on one sheet to print. The counting is in lib/question-map.ts. */
export const dynamicParams = false;
export function generateStaticParams() {
  return questionMapSyllabuses().map((s) => ({ slug: s.slug }));
}

type Props = { params: Promise<{ slug: string }> };

async function load(params: Props["params"]) {
  const s = pastPaperSyllabus((await params).slug);
  return s && hasTopical(s.code) ? { s, d: questionMap(s) } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const x = await load(params);
  if (!x) return {};
  const title = questionMapTitle(x.s, x.d);
  const description = questionMapDescription(x.s, x.d);
  const url = questionMapHref(x.s);
  return {
    title: { absolute: fitTitle(title) },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", images: ["/opengraph-image"] },
    ...searchRobots(mapInSearch(x.s)),
  };
}

const link = "text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default async function QuestionMapPage({ params }: Props) {
  const x = await load(params);
  if (!x) notFound();
  const { s, d } = x;
  const syl = currentSyllabus(s)!;
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Past papers", path: "/past-papers" },
          { name: s.name, path: `/past-papers/${s.slug}` },
          { name: "Question map", path: questionMapHref(s) },
        ])}
      />
      <div className="qm-page mx-auto max-w-3xl px-5 pb-20 pt-8 md:pt-12 lg:max-w-[80rem]">
        <div className="qm-noprint">
          <StudyTop code={s.code} place="topics" />
          <div>
            <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: s.short, href: `/past-papers/${s.slug}` }, { name: "Question map" }]} />
          </div>
        </div>
        <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">
          {s.subject} {codesLabel(s).replace(" / ", " and ")} question map
        </h1>
        <p className="qm-noprint mt-4 max-w-[60ch] text-lg leading-relaxed text-muted-foreground">
          Which question tests which topic, on one sheet. Use it to plan a lesson, a test or a week of revision. Every question opens its paper.
        </p>
        <div className="mt-8">
          <QuestionMap data={d} />
        </div>

        <section aria-labelledby="about" className="qm-noprint mt-14">
          <h2 id="about" className="text-xl font-bold text-foreground">
            How this map was made
          </h2>
          <ul className="mt-4 max-w-[62ch] list-disc space-y-3 pl-5 text-base leading-relaxed text-body marker:text-faint">
            <li>
              It covers {d.questions.toLocaleString("en-GB")} questions from {d.paperCount} papers, {d.from} to {d.to}.
            </li>
            <li>
              The topics are my own sorting, using the {syl.code} syllabus for exams in {syl.exams}.{s.next ? ` Old ${s.code} questions sit under the new ${s.next.code} topics.` : ""}
            </li>
            <li>A written question can test two topics, so it can be on the map twice.</li>
            {d.untagged > 0 && (
              <li>
                {d.untagged} {d.untagged === 1 ? "question is" : "questions are"} left out because {d.untagged === 1 ? "it fits" : "they fit"} no topic on this syllabus.
              </li>
            )}
            {d.removed > 0 && (
              <li>
                {d.removed} multiple choice {d.removed === 1 ? "question is" : "questions are"} left out because Cambridge removed {d.removed === 1 ? "it" : "them"} from marking.
              </li>
            )}
            <li>
              Found a mistake?{" "}
              <Link prefetch={false} href="/corrections" className={link}>
                Tell me
              </Link>{" "}
              and I will fix it.
            </li>
          </ul>
        </section>

        <div className="qm-noprint max-w-3xl">
          <RelatedLinks
            chevron
            links={[
              { href: `/past-papers/${s.slug}/topics`, label: `${s.short} questions sorted by topic` },
              { href: `/past-papers/${s.slug}/most-repeated-topics`, label: `${s.short} most repeated topics` },
              ...syllabusLinks(s.code, ["tuition", "topical", "tool"]).slice(0, 4),
              { href: PREDICTED_PATH, label: `Is a topic ever due? I checked ${FINDINGS.due[0].papers} real papers` },
            ]}
          />
        </div>
      </div>
    </MarketingShell>
  );
}
