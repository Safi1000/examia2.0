import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/JsonLd";
import { FaqList, MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs, QuietClassLine, Section } from "@/components/study/StudyBits";
import { WaitlistBox } from "@/components/tools/WaitlistBox";
import { absolute, breadcrumbLd, faqLd } from "@/lib/seo";
import type { LevelName, SubjectName } from "@/lib/landing";

/** The page around every free calculator: heading, the tool, how it works, questions, the ask. The intro sits in a small About section near the end, so the tool comes straight after the heading. */
export function ToolShell({
  slug,
  name,
  h1,
  intro,
  children,
  how,
  faq,
  related,
  subject,
}: {
  slug: string;
  name: string;
  h1: string;
  intro: string;
  children: ReactNode;
  how: ReactNode;
  faq: Array<{ q: string; a: string }>;
  related?: Array<{ href: string; label: string }>;
  /** The one subject the tool is for: its class page is linked. Left out when the tool covers all three. */
  subject?: SubjectName;
  /** Who the tool is for. Not shown on the page. */
  level?: LevelName;
}) {
  const path = `/tools/${slug}`;
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name, path }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name,
          url: absolute(path),
          applicationCategory: "EducationalApplication",
          operatingSystem: "Any",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <JsonLd data={faqLd(faq)} />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Free tools", href: "/tools" }, { name }]} />
        <h1 className="mt-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{h1}</h1>
        <div className="mt-8">{children}</div>
        <Section title="How it works">{how}</Section>
        <QuietClassLine subject={subject} />
        <Section title="Questions students ask">
          <FaqList items={faq} />
        </Section>
        <section aria-labelledby="about-tool" className="mt-12 border-t border-hairline pt-6">
          <h2 id="about-tool" className="text-sm font-semibold text-muted-foreground">About this tool</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">{intro}</p>
        </section>
        <WaitlistBox source={path} />
        {related && related.length > 0 && (
          <Section title="Read next">
            <ul className="divide-y divide-hairline border-y border-hairline text-lg">
              {related.map((r) => (
                <li key={r.href}>
                  <Link
                    href={r.href}
                    className="group flex min-h-14 items-center justify-between gap-4 py-3 font-semibold text-foreground transition-colors duration-150 hover:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    {r.label}
                    <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-colors duration-150 group-hover:text-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m8 5 5 5-5 5" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </MarketingShell>
  );
}
