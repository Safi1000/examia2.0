import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, TrialBox } from "@/components/study/StudyBits";
import { allArticles } from "@/lib/blog";
import { EXAMPLES, KEY_TERMS, keyTermBySlug, practiceFor, syllabusLinkFor } from "@/lib/key-terms";
import { absolute, breadcrumbLd, fitTitle } from "@/lib/seo";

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

const pill =
  "inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-4 text-base font-semibold text-foreground transition-colors duration-200 hover:border-white/[0.28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default async function KeyTermPage({ params }: Props) {
  const t = keyTermBySlug((await params).slug);
  if (!t) notFound();
  const path = `/key-terms/${t.slug}`;
  const articles = (await allArticles()).filter((a) => t.articles.includes(a.slug));
  const links: Array<{ href: string; label: string }> = [];
  for (const l of t.levels) {
    const p = practiceFor(l.deck, l.cards[0].topic);
    if (p) links.push({ href: p.href, label: `${p.count} past paper questions on ${p.name.toLowerCase()} (${l.codes})` });
    const s = syllabusLinkFor(l.deck);
    if (s) links.push(s);
  }
  for (const a of articles) links.push({ href: `/blog/${a.slug}`, label: a.title });
  const seen = new Set<string>();
  const uniq = links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true)));
  const others = KEY_TERMS.filter((o) => o.slug !== t.slug && o.group === t.group);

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
              {i === 0 && EXAMPLES[t.slug] && (
                <p className="mt-4 max-w-[64ch] text-lg leading-relaxed text-body">
                  <span className="font-semibold text-foreground">Example.</span> {EXAMPLES[t.slug]}
                </p>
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

        {uniq.length > 0 && (
          <nav aria-label="Keep practising" className="mt-14">
            <p className="text-sm font-semibold text-muted-foreground">Keep practising</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {uniq.map((l) => (
                <li key={l.href}>
                  <Link prefetch={false} href={l.href} className={pill}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <TrialBox
          from={`key-term:${t.slug}`}
          classes
          subject={t.group}
          title="Still not clear?"
          body="Bring it to a free lesson and I will go through it with you until it makes sense."
        />

        {others.length > 0 && (
          <nav aria-label={`More ${t.group} key terms`} className="mt-14">
            <p className="text-sm font-semibold text-muted-foreground">More {t.group} key terms</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link prefetch={false} href={`/key-terms/${o.slug}`} className={pill}>
                    {o.term}
                  </Link>
                </li>
              ))}
              <li>
                <Link prefetch={false} href="/key-terms" className={pill}>
                  All key terms
                </Link>
              </li>
            </ul>
          </nav>
        )}
      </div>
    </MarketingShell>
  );
}
