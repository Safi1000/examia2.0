import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { TrackedLink } from "@/components/landing/TrackedLink";
import { LANDING, waLink } from "@/lib/landing";
import { breadcrumbLd, fitTitle } from "@/lib/seo";

/**
 * /contact: the three ways to reach Hamza, the same ones the privacy policy
 * lists. The reply line and the parents line are the homepage's own words.
 */
const title = "Contact Hamza: WhatsApp, Email and Instagram";
const description =
  "Message Hamza Sadakat on WhatsApp, by email or on Instagram about O Level, IGCSE and A Level Accounting, Business and Economics classes.";
const path = "/contact";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

// The same tile as "Where to find me" on /about.
const tile =
  "pc-surface pc-surface-link flex min-h-16 flex-col justify-center rounded-tile px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const link = "font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

function TileText({ label, handle, note }: { label: string; handle?: string; note: string }) {
  return (
    <>
      <span className="block text-base font-semibold text-ink">
        {label} {handle && <span className="break-words font-normal text-faint">{handle}</span>}
      </span>
      <span className="mt-0.5 block text-sm text-faint">{note}</span>
    </>
  );
}

export default function ContactPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Contact", path }])} />
      <article className="pb-20 pt-14 md:pb-28 md:pt-20">
        <div className="mx-auto max-w-3xl px-5">
          <nav aria-label="Breadcrumb" className="text-sm text-faint">
            <Link href="/" className="transition-colors duration-200 hover:text-ink">Home</Link>
            <span aria-hidden className="mx-2">/</span>
            <span aria-current="page" className="text-muted-foreground">Contact</span>
          </nav>
          <h1 className="mt-8 text-4xl font-bold leading-[1.05] tracking-tight text-ink md:text-5xl">Contact me</h1>
          <p className="mt-6 max-w-[65ch] text-lg leading-relaxed text-muted-foreground">
            WhatsApp is the best place to ask about classes. I reply myself, usually within a few hours.
          </p>

          <ul className="mt-10 space-y-3">
            <li>
              <TrackedLink href={waLink()} props={{ from: "contact" }} className={tile}>
                <TileText label="WhatsApp" note="Ask about classes or book a free trial lesson" />
              </TrackedLink>
            </li>
            <li>
              <a href={`mailto:${LANDING.email}`} className={tile}>
                <TileText label="Email" handle={LANDING.email} note="Write to me here if you do not use WhatsApp" />
              </a>
            </li>
            <li>
              <a href={LANDING.instagram} target="_blank" rel="noopener noreferrer me" className={tile}>
                <TileText label="Instagram" handle="@hamzateaches" note="Teaching reels" />
              </a>
            </li>
          </ul>

          <div className="mt-12 max-w-[65ch] space-y-10 text-lg leading-relaxed text-muted-foreground">
            <section aria-labelledby="parents-h">
              <h2 id="parents-h" className="text-xl font-bold text-ink">Parents</h2>
              <p className="mt-4">You can talk to me first. I am happy to have a short call before you decide anything.</p>
            </section>
            <section aria-labelledby="mistake-h">
              <h2 id="mistake-h" className="text-xl font-bold text-ink">Found a mistake?</h2>
              <p className="mt-4">
                Tell me which page it is on. The <Link href="/corrections" className={link}>corrections page</Link> says what to send and lists what I have fixed.
              </p>
            </section>
            <section aria-labelledby="info-h">
              <h2 id="info-h" className="text-xl font-bold text-ink">Your information</h2>
              <p className="mt-4">
                The <Link href="/privacy" className={link}>privacy policy</Link> says what I keep and how to ask me to delete it.
              </p>
            </section>
          </div>
        </div>
      </article>
    </MarketingShell>
  );
}
