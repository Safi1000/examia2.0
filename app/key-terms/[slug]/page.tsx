import { termChecks } from "@/lib/term-checks";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { AskTermLine } from "@/components/blog/ArticleCta";
import { MoreOnThis } from "@/components/blog/MoreOnThis";
import { NextStep } from "@/components/blog/NextStep";
import { TryOne } from "@/components/blog/TryOne";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs } from "@/components/study/StudyBits";
import { questionsById } from "@/lib/article-question";
import { allArticles } from "@/lib/blog";
import { EXAMPLES, KEY_TERMS, QUESTIONS, keyTermBySlug, nextTerm, termPractice, syllabusLinkFor } from "@/lib/key-terms";
import { absolute, breadcrumbLd, fitTitle } from "@/lib/seo";
import { SUBJECT_PAGES, tuitionPath } from "@/lib/subjects";
import { mixedUpForTerm } from "@/lib/mixed-up";

export const dynamicParams = false;

export function generateStaticParams() {
  return KEY_TERMS.map((t) => ({ slug: t.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = keyTermBySlug((await params).slug);
  if (!t) return {};
  const url = `/key-terms/${t.slug}`;
  return {
    title: fitTitle(t.title),
    description: t.description,
    alternates: { canonical: url },
    openGraph: { title: t.title, description: t.description, url, type: "website", images: ["/opengraph-image"] },
  };
}

export default async function KeyTermPage({ params }: Props) {
  const t = keyTermBySlug((await params).slug);
  if (!t) notFound();
  const path = `/key-terms/${t.slug}`;
  const articles = (await allArticles()).filter((a) => t.articles.includes(a.slug));
  const links: Array<{ href: string; label: string }> = [];
  const practice = termPractice(t);
  const [example, test, answer] = termChecks[t.slug] ?? [];
  for (const l of t.levels) {
    const s = syllabusLinkFor(l.deck);
    if (s) links.push(s);
  }
  for (const a of articles) links.push({ href: `/blog/${a.slug}`, label: a.title });
  const seen = new Set<string>();
  const uniq = links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true)));
  const mixed = mixedUpForTerm(t.slug);
  const others = KEY_TERMS.filter((o) => o.slug !== t.slug && o.group === t.group);

  // A real question that uses the word. No question on file: nothing shows.
  const questions = questionsById(QUESTIONS[t.slug] ?? []);
  const next = nextTerm(t);
  const classes = SUBJECT_PAGES.find((p) => p.subject === t.group);

  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbLd([{ name: "Home", path: "/" }, { name: "Key terms", path: "/key-terms" }, { name: t.term, path }]),
          {
            "@context": "https://schema.org",
            "@type": "DefinedTerm",
            name: t.term,
            description: t.levels[0].cards[0].a,
            url: absolute(path),
            inDefinedTermSet: { "@type": "DefinedTermSet", name: "Hamza Teaches key terms", url: absolute("/key-terms") },
          },
        ]}
      />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Key terms", href: "/key-terms" }, { name: t.term }]} />
        <h1 className="mt-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{t.h1}</h1>

        {t.levels.map((l, i) => {
          const [main, ...rest] = l.cards;
          return (
            <section key={l.deck} aria-labelledby={`lvl-${l.deck}`} className="mt-12">
              <h2 id={`lvl-${l.deck}`} className="text-sm font-semibold text-muted-foreground">
                {l.label} <span className="tabular-nums text-faint">({l.codes})</span>
              </h2>
              <p className="mt-3 max-w-[40ch] text-balance text-2xl font-semibold leading-snug text-foreground md:text-3xl">{main.a}</p>
              <p className="mt-5 max-w-[64ch] text-lg leading-relaxed text-body">
                <span className="font-semibold text-foreground">{main.tipLabel}.</span> {main.tip}
              </p>
              {i === 0 && (example || EXAMPLES[t.slug]) && (
                <p className="mt-4 max-w-[64ch] text-lg leading-relaxed text-body">
                  <span className="font-semibold text-foreground">Example.</span> {example || EXAMPLES[t.slug]}
                </p>
              )}
              {i === 0 && test && (
                <div className="mt-6 max-w-[64ch]">
                  <p className="text-balance text-lg font-semibold text-foreground">{test}</p>
                  <details>
                    <summary className="cursor-pointer py-3 font-semibold text-body focus-visible:outline-gold">Check your answer</summary>
                    <p className="leading-relaxed text-body">{answer}</p>
                  </details>
                </div>
              )}
              {rest.length > 0 && (
                <dl className="mt-8 space-y-6">
                  {rest.map((c) => (
                    <div key={c.q}>
                      <dt className="text-lg font-semibold text-foreground">{c.q}</dt>
                      <dd className="mt-1 max-w-[64ch] text-lg leading-relaxed text-body">{c.a}</dd>
                      <dd className="mt-2 max-w-[64ch] text-base leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-foreground">{c.tipLabel}.</span> {c.tip}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}

        {questions && <TryOne slug={`key-terms/${t.slug}`} questions={questions} heading="Can you spot it in a real question?" />}

        {practice.length > 0 && (
          <nav aria-label="Past paper practice" className="mt-10">
            <h2 className="text-lg font-semibold text-foreground">Past paper questions on this</h2>
            {practice.map(p => <Link key={p.href} prefetch={false} href={p.href} className="block py-3 font-semibold text-body underline underline-offset-4 focus-visible:outline-gold">{p.label}</Link>)}
          </nav>
        )}
        {next && <NextStep step={{ href: `/key-terms/${next.slug}`, title: next.h1 }} />}

        <AskTermLine slug={t.slug} term={t.term} />

        <MoreOnThis
          label="More on this"
          groups={[
            { title: "Keep practising", links: [...(mixed ? [{ href: mixed.href, label: `Easily mixed up: ${mixed.title}` }] : []), ...uniq] },
            { title: `More ${t.group} key terms`, links: [...others.map((o) => ({ href: `/key-terms/${o.slug}`, label: o.term })), { href: "/key-terms", label: "All key terms" }] },
            { title: "My classes", links: classes ? [{ href: tuitionPath(classes.slug), label: `${t.group} classes` }] : [] },
          ]}
        />
      </div>
    </MarketingShell>
  );
}
