import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { LostPage } from "@/components/study/LostPage";

export const metadata: Metadata = {
  title: "Page not found | Hamza Teaches",
  robots: { index: false, follow: true },
};

/** Shown for any address that does not exist, in the public site's look. */
export default function NotFound() {
  return (
    <MarketingShell heroCta>
      <section className="mx-auto w-full max-w-2xl px-5 pb-24 pt-14 md:pt-20">
        <h1 className="text-balance text-3xl font-bold leading-tight text-foreground md:text-5xl">This page isn&apos;t on the syllabus.</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">The link may be old or mistyped. Search for what you wanted.</p>
        <div className="mt-8">
          <LostPage />
        </div>
        <nav aria-label="Popular pages" className="mt-10">
          <ul className="flex flex-wrap gap-x-7 text-base">
            {[
              { href: "/past-papers", label: "Past papers" },
              { href: "/tools", label: "Free tools" },
              { href: "/", label: "Home" },
            ].map((l) => (
              <li key={l.href}>
                <Link
                  prefetch={false}
                  href={l.href}
                  className="inline-flex min-h-11 items-center font-semibold text-muted-foreground transition-colors duration-150 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </section>
    </MarketingShell>
  );
}
