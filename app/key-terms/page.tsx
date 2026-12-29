import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs } from "@/components/study/StudyBits";
import { KEY_TERMS, TERM_GROUPS } from "@/lib/key-terms";
import { absolute, breadcrumbLd, fitTitle } from "@/lib/seo";

const title = "Key Terms: Accounting, Business and Economics Definitions";
const description =
  "Plain definitions for O Level, IGCSE, AS and A Level Accounting, Business and Economics, each with an exam tip and the past paper questions on that topic.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/key-terms" },
  openGraph: { title, description, url: "/key-terms", type: "website", images: ["/opengraph-image"] },
};

export default function KeyTermsHub() {
  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbLd([{ name: "Home", path: "/" }, { name: "Key terms", path: "/key-terms" }]),
          {
            "@context": "https://schema.org",
            "@type": "DefinedTermSet",
            name: "Hamza Teaches key terms",
            url: absolute("/key-terms"),
            hasDefinedTerm: KEY_TERMS.map((t) => ({ "@type": "DefinedTerm", name: t.term, url: absolute(`/key-terms/${t.slug}`) })),
          },
        ]}
      />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Key terms" }]} />
        <h1 className="mt-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">Key terms</h1>
        <Link prefetch={false} href="/key-terms/mixed-up" className="mt-5 inline-flex min-h-11 items-center text-lg font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          Terms students mix up, and how to tell them apart
        </Link>
        {TERM_GROUPS.map((g) => (
          <section key={g} className="mt-12">
            <h2 className="text-xl font-bold text-foreground md:text-2xl">{g}</h2>
            <ul className="mt-5 space-y-6">
              {KEY_TERMS.filter((t) => t.group === g).map((t) => (
                <li key={t.slug}>
                  <Link prefetch={false}
                    href={`/key-terms/${t.slug}`}
                    className="group block min-h-11 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
                  >
                    <span className="text-lg font-semibold text-foreground transition-colors duration-200 group-hover:text-muted-foreground">{t.term}</span>
                    <span className="mt-1 block max-w-[64ch] text-base leading-relaxed text-muted-foreground">{t.levels[0].cards[0].a}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </MarketingShell>
  );
}
