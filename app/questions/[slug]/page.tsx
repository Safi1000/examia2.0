import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { RelatedLinks } from "@/components/study/RelatedLinks";
import { ASKED_QUESTIONS, askedPath, askedQuestion, type AskedSection } from "@/lib/asked-questions";
import { breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { DEFAULT_SCHEDULE, LEVEL_LABEL, span, type LevelKey } from "@/lib/timetable";

const inline = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

/** "[words](/path)" in the data becomes a link; everything else stays text. */
function rich(text: string): ReactNode {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push(
      <Link key={m.index} href={m[2]} className={inline}>
        {m[1]}
      </Link>,
    );
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** Plain text for structured data and meta: links lose their brackets. */
const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

/** The weekly blocks per level, from the standard timetable (same table as the online classes page). */
function blocks() {
  const order: LevelKey[] = ["A2", "O", "AS"];
  return order.map((level) => {
    const slots = DEFAULT_SCHEDULE.slots.filter((s) => s.level === level).sort((a, b) => a.start.localeCompare(b.start));
    return { level, from: slots[0]?.start ?? "", to: slots[slots.length - 1]?.end ?? "", subjects: slots.map((s) => s.subject) };
  });
}

/**
 * A table whose cells hold sentences: they wrap on desktop, and on a phone each
 * row becomes a short list with its column name in front of every line.
 */
function QTable({ head, rows, caption }: { head: string[]; rows: string[][]; caption: string }) {
  return (
    <>
      <ul className="sm:hidden" aria-label={caption}>
        {rows.map((r, i) => (
          <li key={i} className={i > 0 ? "border-t border-hairline py-4" : "pb-4"}>
            <p className="font-semibold text-foreground">{r[0]}</p>
            {r.slice(1).map((c, j) => (
              <p key={j} className="mt-1.5 text-base leading-relaxed text-body">
                {head[j + 1] && <span className="font-semibold text-muted-foreground">{head[j + 1]}: </span>}
                {c}
              </p>
            ))}
          </li>
        ))}
      </ul>
      <div className="hidden overflow-hidden rounded-tile border border-hairline sm:block">
        <table className="w-full border-collapse text-left text-base">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-card-raised">
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col" className="px-4 py-3 text-sm font-semibold text-muted-foreground">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-hairline align-top">
                {r.map((c, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="px-4 py-3 font-semibold text-foreground">
                      {c}
                    </th>
                  ) : (
                    <td key={j} className="px-4 py-3 leading-relaxed text-body">
                      {c}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Body({ s }: { s: AskedSection }) {
  return (
    <Section title={s.title}>
      <div className="space-y-5 text-lg leading-relaxed text-body">
        {s.table && <QTable caption={s.table.caption} head={s.table.head} rows={s.table.rows} />}
        {s.schedule && (
          <Table
            caption="Weekly class times, Pakistan time"
            head={["Level", "Time", "Subjects"]}
            rows={blocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
        )}
        {s.paras?.map((p) => <p key={p.slice(0, 40)}>{rich(p)}</p>)}
        {s.bullets && (
          <ul className="list-disc space-y-2 pl-5">
            {s.bullets.map((b) => (
              <li key={b.slice(0, 40)}>{rich(b)}</li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

export const dynamicParams = false;
export function generateStaticParams() {
  return ASKED_QUESTIONS.map((q) => ({ slug: q.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = askedQuestion((await params).slug);
  if (!q) return {};
  const url = askedPath(q.slug);
  return {
    title: fitTitle(q.seoTitle),
    description: q.description,
    alternates: { canonical: url },
    openGraph: { title: q.seoTitle, description: q.description, url, type: "article", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title: q.seoTitle, description: q.description, images: ["/opengraph-image"] },
  };
}

export default async function AskedQuestionPage({ params }: Props) {
  const q = askedQuestion((await params).slug);
  if (!q) notFound();
  const faq = q.faq.map((f) => ({ q: f.q, a: plain(f.a) }));
  const related = q.related.map((s) => askedQuestion(s)).filter((x) => x !== null);
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Questions", path: "/questions" },
          { name: q.question, path: askedPath(q.slug) },
        ])}
      />
      <JsonLd data={faqLd([{ q: q.question, a: plain(q.answer) }, ...faq])} />
      <article className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Questions", href: "/questions" }, { name: q.kind === "comparison" ? "Comparison" : "Answer" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">{q.question}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground md:text-xl">{rich(q.answer)}</p>
        {q.sections.map((s) => (
          <Body key={s.title} s={s} />
        ))}
        <TrialBox
          from={`questions:${q.slug}`}
          title="Try one class. Then decide."
          body="Join a real class at your level, free, and see how it works before you decide."
          classes
        />
        {q.faq.length > 0 && (
          <Section title="More questions">
            <FaqList items={faq} />
          </Section>
        )}
        <RelatedLinks
          links={[
            ...related.map((r) => ({ href: askedPath(r.slug), label: r.question })),
            { href: "/questions", label: "All questions students and parents ask" },
            { href: "/online-classes", label: "Online classes: times and what you get" },
          ]}
        />
      </article>
    </MarketingShell>
  );
}
